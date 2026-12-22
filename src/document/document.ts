import { validateCustomMaterials, pruneMaterials, BUILT_IN_MATERIAL_IDS } from './materials';
import { validatePrices } from './projectPrices';
import { GLUE_MAX_STRIPS } from './glueStrips';
import { DEFAULT_MATERIAL, DEFAULT_KERF, DEFAULT_GLUE_LENGTH, DEFAULT_GLUE_WIDTH, DEFAULT_PROUD, GLUE_LENGTH_LIMIT, GLUE_WIDTH_LIMIT, PROUD_LIMIT, isSheetGood, isCustomMaterialId, materialKind } from './types';
import type {
  Board, BoardGlueUp, BiscuitSize, DominoSize, Instance, Definition, Cut, AngleCut, RoundTenon, RectTenon, Mortise, MiterSlot, MiterKey, BiscuitSlot, Dovetail, AngleKind, HoleRow, CurveCut, CurveSegment, CutFrom, Dimension, Rotation, Posture, Grain, SloydDocument, FlatDocument, Guide, GuidePoint, SavedView, SavedViewCamera, DimAnchor, DimFrac, PlacedDimension,
  Shape, StoredBoard, ProfileCut, ProfileEnd, ProfileKind, ProfileSide, BandType, Band, CornerRule, HardwareType, BoltDeclaration, HardwareUse, Lean,
} from './types';
import type { SharedField } from './links';
import { validSection, type Section } from './section';
import type { LengthDisplay } from '../units/length';
import { dissolveShapes, pruneShapes, isShaped, resolveBoard, shapeMap } from './shapes';
import { linksToShapes } from './linksToShapes';
import { ROOT_STORAGE_ID } from './treeEdit';
import { nextId } from './ids';
import { BUILT_IN_BAND, BUILT_IN_BAND_ID, BAND_KINDS, CORNER_RULES, canonicalBands } from './bandModel';
import { canonicalHardware, HARDWARE_COUNT_MAX, PACK_SIZE_MAX, rememberedFor } from './hardwareModel';
import { ANGLE_KINDS, deriveKind } from './angleCuts';
import { HOLE_COUNT_MAX, headProblem, openPlain, taperPlain, validPointAngle, validTaper } from './holes';
import { foldKerf, MAX_SHOULDER_SLOPE, withTenons } from './roundTenons';
import { withRectTenons } from './rectTenons';
import { withMiterSlots } from './miterSlots';
import { BISCUIT_SIZES } from './biscuitModel';
import { DOMINO_SIZES } from './dominos';
import { withMiterKeys } from './miterKeys';
import { withBiscuitSlots } from './biscuitSlots';
import { DOVETAIL_COUNT_MAX, withDovetails } from './dovetailModel';
import { withinTiltBound } from './holeTilt';
import { PROFILE_KINDS, profileOf, profileAsymmetric, canonicalRun } from './profiles';
import { CURVE_EPS, CURVE_SEGMENTS_STORED_MAX, SPLINE_THROUGH_MAX, cutoutFields, halfCircleSlack, handholdFields, outlineDropped } from './curves';
import { mirrorCutAlong } from './mirrorCut';
import { dropUnresolved, repairTree } from './treeRepair';
import { positionAxisOf, horizontalOf } from './geometry';
import { isSwing, seamFree, withinBound } from './lean';
import { lineThrough } from './lineModel';

export * from './types';
export * from './materials';
export * from './links';
export * from './shapes';
export * from './frames';
export * from './tree';
export * from './treeEdit';
export * from './treeOps';
export { boardExtents, boardCenter, reorientedPosition, axisDimensions, DIMENSION_ORDER, positionAxisOf, axisFrame, toWorldOffset, fromWorldOffset, spanToWorldOffset } from './geometry';

export { CHAMFER_EDGES, bevelAcross, bevelCut, bevelFields, chamferCut, chamferFields, defaultBevel, defaultChamfer, defaultRaisedPanel, angleCutRemovesNothing, angleCutValues, defaultMiter, defaultMiterPair, defaultTaper, defaultTaperFaces, TAPER_FOUR, TAPER_TWO, miterCut, miterDegrees, miterFields, miterRatio, taperCut, taperFields, compoundCut, compoundFields, deepestCorner } from './angleCuts';
export type { BevelFields, ChamferFields, CompoundFields, MiterFields, V3 } from './angleCuts';
export { HOLE_COUNT_MAX, HOLE_EPS, headReach, acrossOf, axialOffset, bodyPlanes, clipPolygon, clipPlan, holeBottom, holePieces, pieceRole, holePrism, holeRing, holeRowValues, holeTouches, holeTouchesBox, minusPrism, ringInside, tiltedHole, mm, defaultHole, defaultShelfPinRow, defaultHingeCup, defaultCountersunkScrew, defaultCounterboredScrew, defaultBoltAndNut, exitDefault, defaultCamLock, defaultCamBoltBore } from './holes';
export type { Hole, HeadKind, Plane } from './holes';
export { isTilted, retilt, tiltDegrees, withinTiltBound } from './holeTilt';

export { boredDiameter, boredTaper, deadSockets, heightRefusal, legsUnder, movesRefusal, orphanSockets, SOCKET_DEAD, staleSocketOf, socketStale } from './legSockets';
export { CURVE_EPS, CURVE_SEGMENTS_MAX, CURVE_TOLERANCE, curveValues, uvDims, curveOutline, localSegments, arcChords, curveFaults, archCurve, archFields, bowCurve, bowFields, cornerCurve, cornerFields, deriveCurveKind, curveAs, curveKindChoice, defaultArch, defaultNotch, defaultBow, defaultCorner, defaultCorners } from './curves';
export type { P2, LocalArc, CurveKindChoice } from './curves';
export { DEFAULT_PROFILE_EDGE, PROFILE_EDGES, PROFILE_KINDS, defaultProfile, profileAsymmetric, profileFields, profileOf, profileFromFields, profileToFields, geometryBoard } from './profiles';

export type { ProfileEdge, ProfileFields, ProfileKind } from './profiles';

export { cutHoleRims, holeFaults, holeInStock, holeVoid, stockChecks } from './holeFaults';
export type { HoleFault, StockChecks, VoidPiece } from './holeFaults';
export { jointRefusal } from './angledRefusal';
export type { AngleConflict, TaperConflict } from './angledRefusal';
export { cleanName, uniqueName } from './names';
import { cleanName, dedupeNames, uniqueName } from './names';
import { capFault, capLoadSentence } from './caps';
export type { Named } from './names';
export { pocketCells, CUT_GEOMETRY_KEYS, cutKeysOf, clippedRegion, cutShape, storedAsShape, cutRemovesNothing, pointToLocalXYZ, solidWorldBox, wholeBoard } from './cuts';

export { SMOOTH_EPS, partGeometry } from './bodies';

export type { Body, BodyFace } from './bodies';
export { buildCutList } from './cutlist';
export { selectionWeight } from './weight';
export { findTenons } from './tenons';

export type { DiagramCut, DiagramOpening, DiagramView } from './diagram';

export type { Nesting, NestedSheet } from './nesting';
export { canonicalLine, guideCandidates, guideSnapPoints, heldBoard, heldRoot, lineDir, lineSpan, lineThrough, newLineOf, ownedByGuide, sameNewLine, tapeLineFor, offsetPoint, sameSnapPoint, snapPointsFor, tapeAxisFromKey, towardFor } from './snapPoints';
export type { BoardSnapPoint, NewLine, SnapKind, SnapPoint } from './snapPoints';
export { keepsCandidate, lineFaceCandidates } from './lineFaces';
export { sectionSnapPointsFor } from './capSnaps';
export { partBounds, partsBounds } from './worldBounds';
export { leanMap } from './lean';
export { keptBySection, sectionAxisIndex, sectionPlaneOf, sectionSpan, sectionCaps, validSection } from './section';
export { unionLoops } from './outline';
export type { Section, SectionAxis } from './section';

/**
 * v5 added `stock.kerf`.
 *
 * Note the bump is NOT needed to upgrade an old file — an absent `stock`
 * simply defaults, exactly as an absent `units.precision` does. It is needed
 * for the gate at the OTHER end: without it, a v4 build would open a file
 * where the user set a 1/4" kerf, silently drop the field, and print a
 * different sheet count than the build that saved it. A wrong purchasing
 * number with no indication anything was lost.
 *
 * v6 added `guides`.
 *
 * v6's bump argument is NOT v5's, and the difference is worth keeping: v5
 * existed because a v4 build would drop a user-set kerf and print a DIFFERENT
 * SHEET COUNT — a wrong purchasing number with nothing indicating loss.
 * Guides produce no number at all; nothing on the cut list reads them. The
 * argument here is plain silent data loss on round-trip: a v5 build opens a
 * v6 file, drops every guide the user placed, autosaves, and they are gone.
 * Weaker consequence, same class, still exactly what the gate is for.
 *
 * v7 added `Cut.stopMin`/`stopMax` (stopped cuts: mortises, stopped dados).
 * Document-level in shape — no rawBoards.map step — because 0 is the correct
 * value for every older cut, all of which run fully across; validateCuts
 * defaults it. The bump's argument is WRONG GEOMETRY, stronger than v6's data
 * loss: a v6 build opening a v7 file would ignore the stops, show a blind
 * mortise as a through-dado with nothing saying so, and autosave that shape
 * back. The gate makes it refuse the file instead.
 *
 * v8 made rotation 90 a TRUE quarter turn and legalised 180 and 270 (quarter-turns
 * spec §4). `trueTurnsToV8` mirrors the cuts of 90° parts so they look exactly as
 * before. The bump's argument is WRONG GEOMETRY: a v7 build reads 180 and 270 as
 * invalid, falls back to 0, shows a different part and autosaves it.
 *
 * v9 added `Board.link`, the label of a linked-parts group (linking spec §2).
 * Document-level: no per-board step, an absent label is an unlinked part. The
 * bump's argument is SILENT DATA LOSS on round-trip: a v8 build drops every
 * `link` on open and autosaves, and the links are gone with nothing saying so.
 * (Links are now shapes: components spec §2.)
 *
 * v10 added assemblies: `instances` and `definitions` (assemblies spec §2.5).
 * Document-level: both default to `[]`, so no file needs upgrading. The bump's
 * argument is SILENT DATA LOSS on round-trip, stronger than v9's: a v9 build
 * drops both fields, so every part inside an assembly vanishes, and it
 * autosaves. `repairTree` runs after validation on every load (invariant 46).
 *
 * v11 added `shapes` and shared definitions (components spec §2.4): a shaped
 * part stores only its own fields and names a Shape, and several instances may
 * name one definition. The bump's argument is SILENT DATA LOSS, the strongest
 * yet: a v10 build would see shaped parts with no size and copy every shared
 * definition, silently un-sharing every component, then autosave. The v10 ->
 * v11 step turns each `link` label into one Shape (`linksToShapes`): members
 * equal to the label's first member in worldParts order use it, a differing
 * member stays plain and unlinked, and nothing moves. It runs AFTER validation
 * but BEFORE repairTree, because its input map is keyed by the stored objects
 * validateBoard returned and repairTree's name dedupe replaces renamed ones.
 * Guarded by `version < 11` (a v11 file's `link` is ignored), but unlike v8's
 * mirror it is not idempotence-sensitive: a v11 file carries no links, so
 * there is nothing a second run could change. Below v11, repairTree still
 * copies a definition placed twice (step 4); from v11 it keeps the sharing.
 *
 * v12 (follow-up 215): `axisFrame` reverses an on-edge part's thickness axis so
 * every posture has one hand. Same shape of harm as v8: a v11 build reads the
 * mirrored cuts in the old frame and silently shows wrong geometry. The v11 ->
 * v12 step (`onEdgeToV12`) mirrors each on-edge part's, definition's and
 * Shape's stored cuts along thickness, so world solids do not move. It runs
 * AFTER validation and `linksToShapes`, BEFORE repairTree, guarded by
 * `version < 12`, and like v8's mirror it is NOT idempotent.
 *
 * v13 (mirrored instances): `Instance.mirrored`, kept only when literally
 * `true`. No step: an absent flag is an unmirrored placement, so no file needs
 * upgrading. The bump's argument is WRONG GEOMETRY: a v12 build would drop
 * `mirrored` and draw the mirrored copy unmirrored, a second left cabinet where
 * the right one was, and autosave it.
 *
 * v14 added `Board.angleCuts` (angle-cuts spec §5.1): document-level, no step — an absent field defaults to [].
 * The harm of a v13 build is silent loss on round trip: it drops every angle cut and autosaves.
 *
 * v15 (custom materials spec §2.3): `materials`, document-level, no step. Harm a v14 build would do: a custom material silently becomes pine.
 *
 * v16 (holes spec §5.1): `Board.holes` (and `Shape.holes`), document-level, no step — an absent field defaults to [].
 * Harm a v15 build would do: silent loss on round trip — it drops every hole row and autosaves.
 *
 * v17 (curves spec §6.1): `Board.curves` (and `Shape.curves`), document-level, no step — an absent field defaults to [].
 * Harm a v16 build would do: silent loss on round trip — it drops every curve and autosaves. From v17 on, a segment
 * type this build does not know refuses the document (spec §2.4), so a later segment type needs no bump.
 *
 * v18 (profile runs spec §3.2): `Board.profiles` (and `Shape.profiles`), document-level, no step — an absent field defaults
 * to [], and every curve `profileOf` recognises is MOVED into it on every load (spec P8; idempotent). Harm a v17 build would
 * do: silent loss — it drops every profile and autosaves. From v18 on, a profile whose run or kind this build cannot build
 * refuses the document (spec P2), so a later run needs no bump.
 *
 * v19 (edge banding spec §2.3): `bandTypes` (document) and `Board.bands`/`cornerRule` (and the Shape's), document-level, no
 * step — absent fields default ([BUILT_IN_BAND], [], 'long'). Harm a v18 build would do: silent loss — it drops every band
 * and band type and autosaves, and a banded panel's cut list prints its FINISHED size as the cut size. From v19 on, a band
 * type `kind` this build does not know refuses the document, so a later kind needs no bump.
 *
 * v20 (hardware spec §2.3): `hardwareTypes` (document) and `hardware` (document, part, shape, definition), document-level, no
 * step — absent fields default to []. Harm a v19 build would do: silent loss — it drops every hardware type and entry and
 * autosaves. Hardware types validate BEFORE the parts, so an entry naming a type this file carries keeps it.
 *
 * v21 (mirrored links spec §3): `mirrored` on a SHAPED stored part, kept only when literally `true` (any other value
 * dropped; dropped from a plain part). No step: an absent flag is an unmirrored user. Harm a v20 build would do: it
 * ignores the flag and draws the mirrored side with its Shape's own hand — pins on the outside, edging on the back —
 * silently, and autosaves it. So a v21 file must be refused by a v20 build.
 *
 * v22 (splayed legs spec §3.1, §3.6): `lean` ({ x, z, face }) on a part or a Shape, document-level, no step — an absent
 * lean is a part standing true. The loader drops a lean on any posture but 'upright', a non-finite or out-of-bound slope
 * (`withinBound`), a `face` other than width | thickness, and a zero lean; it stores the seam-free form (`seamFree`). It
 * refuses nothing on content. Harm a v21 build would do: it ignores the lean, so a splayed leg is drawn and cut as a
 * plumb one — a stool's legs stand straight, its cut list and drawings lose the lean — silently, and autosaves it.
 * So a v22 file must be refused by a v21 build.
 *
 * v23 (angled holes spec §3): `tiltAlong` / `tiltAcross` on a hole row — the bit's travel per inch of axial travel (along
 * the face's normal), along the row and across it, relative to the row's own flags — document-level, no step: an absent tilt is a square bore. The loader
 * keeps a tilt only when finite and non-zero (zero is stored as absent) and DROPS the row, never the part, on a non-finite
 * slope or one past the bound (`withinTiltBound`: each |slope| <= 1, resultant <= 1, 45 degrees, within lean's 1e-9 allowance). It refuses nothing on
 * content. Harm a v22 build would do: it rebuilds each row field by field, drops the tilt and drills the bore square — a
 * seat's leg sockets point straight down — silently, and autosaves it. So a v23 file must be refused by a v22 build.
 *
 * v24 (round tenons spec §3): `tenons` on a part, absent when the part has none (never `[]`), document-level, no step. Each
 * is `{ id, end, diameter, length }`, at most one per end, canonical order (min, then max). The loader DROPS a malformed one
 * (a missing or non-finite number, a non-positive diameter or length, an unknown end, a second one for an end: the first
 * wins) and KEEPS a well-formed faulted one; it refuses nothing on content. Harm a v23 build would do: it rebuilds each part
 * field by field, drops the tenons and loads the leg as full-section stock all the way into the seat — silently, and
 * autosaves it. So a v24 file must be refused by a v23 build.
 *
 * v25 (square-set legs spec §3.4): `square: true` on a lean (a square-set leg, never turned about its own axis) and
 * `across: { rise, from }` on an end miter (a second slope across the through dimension) — document-level, no step:
 * absent fields default (a turned lean, a single slope). The loader keeps `square` only when exactly `true` (anything
 * else is dropped from the lean, which stays) and DROPS the cut, never the part, on a malformed `across` (a rise that is
 * not finite and > 0, a `from` other than min | max, or `across` on anything but a resolved `kind 'miter'` with `face
 * 'length'`). It refuses nothing on content. Harm a v24 build would do: it rebuilds the lean field by field and drops
 * `square`, so the leg re-twists by the seam-free twist (about 33° at 8°/12°) — its level cuts no longer level, its
 * sockets point wrong; and it rebuilds each angle cut field by field and drops `across`, so a compound foot loads as a
 * single slope and rocks — both silently, and it autosaves. So a v25 file must be refused by a v24 build.
 *
 * v26 (dovetails spec §3.4, §8): `dovetails` on a part, absent when the part has none (never `[]`), document-level, no
 * step. Each is `{ id, dim, end, role, count, slope, pin, depth, outside? }`, at most one per `(dim, end)`, canonical order
 * (length min, length max, width min, width max). The loader DROPS a malformed one, never the part (not an object, `dim`
 * not length | width, `end` not min | max, `role` not tails | pins, `count` not an integer from 1 to DOVETAIL_COUNT_MAX (100), a non-finite or
 * non-positive `slope`, `pin` or `depth`, a pins entry without a valid `outside`, a second one for a `(dim, end)`: the
 * first wins), drops a tails entry's stray `outside` (the entry kept), and KEEPS a well-formed faulted one; it refuses
 * nothing on content. Harm a v25 build would do: it rebuilds each part field by field, drops the dovetails and loads both
 * parts of every corner as full plain stock run out to the outside faces — two boards interpenetrating at every corner —
 * silently, and autosaves it, losing the joint. So a v26 file must be refused by a v25 build.
 *
 * v27 (half-blind dovetails spec §8): `lap?: number` on a dovetail, the wood left standing over the sockets on the pin part's
 * outside face (pins entries only; absent = a through dovetail), document-level, no step. The loader keeps `lap` on either
 * role when it is finite and > 0 and DROPS the ENTRY, never the part, when it is present and is not (0, negative, NaN, a
 * string); an absent `lap` adds no key; a well-formed faulted lap (past the part) is KEPT. It refuses nothing on content.
 * Harm a v26 build would do: it rebuilds each dovetail field by field and drops `lap`, so the half-blind corner loads as a
 * THROUGH dovetail — the pin part's sockets cut clean out to its outside face, the lap wood gone and the tail part's
 * end no longer shortened to match, the tails standing proud — silently, and it autosaves it, losing the hidden joint.
 * So a v27 file must be refused by a v26 build.
 *
 * v28 (weight spec §3.3–3.4): `density?: number` (lb/ft³) on a custom material. No step: an absent density is unweighed and
 * stores no key. `validateCustomMaterial` keeps a density in (0, DENSITY_MAX] on any kind and drops a malformed one — the
 * FIELD, never the material. Harm a v27 build would do: it rebuilds each material field by field, drops `density`, and the
 * next autosave writes the project without it — silent loss on round trip. So a v28 file must be refused by a v27 build.
 *
 * v29 (saved views spec §2): `views: SavedView[]` on the document. No step: an absent field loads as `[]`; `validateViews`
 * drops a malformed entry and repairs ids and names. Harm a v28 build would do: it rebuilds the document field by field,
 * ignores `views`, and the next autosave writes the project without them — every saved view silently lost. So a v29 file
 * must be refused by a v28 build.
 *
 * v30 (counterbores spec §3): `head` / `headDiameter` / `headDepth` / `headAngle` on a hole row. No step: an absent head is a
 * plain bore. The loader carries every present head key to `headProblem` and DROPS the row, never the part, when it says the head is malformed, not wider than the bore, too deep for a blind row, or on a tilted row. Harm a v29 build would
 * do: it rebuilds each row field by field, drops the head and drills the plain bore — silently, and autosaves it. So a v30
 * file must be refused by a v29 build.
 *
 * v31 (construction-lines spec §2): a guide may carry `axis` (a construction line; its `at[axis]` is stored 0). No step: an absent
 * `axis` is a point. The loader drops an entry whose `axis` is present and not x/y/z, and zeroes a line's along-axis coordinate.
 * Harm a v30 build would do: it rebuilds each guide as `{ id, at }`, so every line silently becomes a point at its stored
 * position and the next autosave writes that — the lines are lost. So a v31 file must be refused by a v30 build.
 *
 * v32 (construction-lines-2 spec §2.3): a guide may carry `to` (an oblique construction line through `at` and `to`). No step: an
 * absent `to` is a point or an axis line. The loader keeps `{ id, at, to }` when both are three finite numbers that differ, drops
 * an entry whose `to` is malformed, equal to `at`, or beside an `axis`, and loads a `to` that makes the line axis-parallel as the
 * canonical axis line. Harm a v31 build would do: it reads an entry with no `axis` as a guide point and keeps it at `at`, so the
 * oblique line is lost on the next autosave and a stray point is left behind. So a v32 file must be refused by a v31 build.
 *
 * v33 (placed-dimensions spec §2): `dimensions: PlacedDimension[]` on the document. No step: an absent field loads as `[]`;
 * `validateDimensions` drops a malformed entry, repairs ids, and never touches a `part` reference. Harm a v32 build would do: it
 * rebuilds the document as a literal of known fields, so `dimensions` is dropped and the next autosave writes the project
 * without them — every placed dimension silently lost. So a v33 file must be refused by a v32 build.
 *
 * v34 (lipped-fronts spec §8): `lip?: number` on a dovetail (the wood past the joint on a lipped drawer front). No step: absent
 * means not lipped. Harm a v33 build would do: it rebuilds each dovetail from its known keys and drops `lip`, so it would load the
 * front's sockets at the END face rather than the shoulder, cut through the lip, with no rabbets; the next autosave then loses the
 * lip for good. So a v34 file must be refused by a v33 build. A `lip` that is not finite and > 0, or sits on an entry with no
 * `lap`, drops the ENTRY (the part is kept); a well-formed faulted one is kept.
 * Chunk 2, the same schema: `lipEdges?: 'min' | 'max' | 'both'` on a lipped PINS entry (the pin part's J faces lipped too).
 * Its own harm in a v33 build: dropped with `lip`, the front keeps its grown J size, so the layout runs over the whole grown J
 * — every socket shifted off its tail — and no J rabbet is cut; the next autosave loses which edges were lipped. (A build
 * that knew `lip` but not `lipEdges` would do the same.) A `lipEdges` that is not min | max | both, sits on a tails entry, or
 * on an entry with no `lip` drops the ENTRY (the part kept).
 *
 * v35 (uneven-corners spec §6): `plainMin?: number`, `plainMax?: number` on a dovetail (the plain wood a taller part keeps past
 * the shared span of an uneven corner, part-local on J, inches). No step: absent means no margin. Harm a v34 build would do: it
 * rebuilds each dovetail from its known keys and drops both, so the taller part's layout runs over its WHOLE J instead of the
 * shared span — the sockets or tails stretch past the shorter part and no longer meet it — and the next autosave loses the
 * margins for good. So a v35 file must be refused by a v34 build. A margin that is not finite and > 1e-9 drops the ENTRY (the
 * part is kept); a well-formed faulted one (beside J lips) is kept.
 *
 * v36 (hardware-from-holes spec §3.3): `HardwareUse.row` on a part's (Board or Shape) hardware entry, naming one of its OWN hole
 * rows (count per hole); document-level, no step. An entry whose `row` is not a non-empty string naming a row of the same
 * part (a Shape's against the Shape's holes) is dropped; a definition's or the project's list never carries `row`. Harm a v35
 * build would do: it reads a link as a typed per-hole count and may replace a typed entry, a silent wrong count.
 *
 * v37 (apron-tenons spec §3, §6): `rectTenons?: RectTenon[]` and `mortises?: Mortise[]` on a part (Board or Shape), each absent when
 * the part has none (never `[]`, never `undefined`); document-level, no step. A malformed entry is dropped (`validateRectTenons`,
 * `validateMortises`), a faulted well-formed one kept, ids repaired per board. Harm a v36 build would do: `validateBoard` rebuilds
 * each part field by field, so it silently drops both keys — the leg loads unmortised, the apron's stock runs past its shoulders
 * into the leg, and the next autosave loses both for good. So a v37 file must be refused by a v36 build.
 *
 * v38 (through-tenons spec §4, §8): a mortise may be `through: true` (and then stores NO `depth`; `mortiseDepth` derives it), and a
 * rect tenon may carry wedge kerfs (`wedges` 1 to 3, `wedgeDepth`, `wedgeKerf`: all three or none); document-level, no step.
 * A malformed group drops the entry, a faulted well-formed one is kept. Harm a v37 build would do: a through mortise has no
 * `depth`, so it DROPS it as malformed (the post loads unmortised, the stretcher's tenon overlaps it, the check reports it
 * unsupported, and the next autosave loses the mortise for good), and it drops the kerf fields silently (a wedged tenon becomes
 * plain). So a v38 file must be refused by a v37 build.
 *
 * v38 also carries the haunch (spec §4.3, §8; chunk 2, folded into the same bump, as chunk 1 is not deployed): a rect tenon's
 * `haunchFrom`, `haunchInset`, `haunchLength` and a mortise's `haunchSide`, `haunchLong`, `haunchDepth`, each group all or none,
 * no step. Harm in a build without haunches: it drops the haunch fields, so the tenon builds without its haunch and the mortise
 * without its step, the joint still seats (both lost alike), nothing warns, and the next autosave loses both for good: a wrong
 * joint, silently. So it must be refused by the older build.
 *
 * v39 (splined miters spec §3, §8): a part's `miterSlots?: MiterSlot[]`, absent when none (never `[]`, never `undefined`); document-level,
 * no step. A malformed entry is dropped (`validateMiterSlots`), a faulted well-formed one kept, ids repaired per board. Harm a v38
 * build would do: `validateBoard` rebuilds each part field by field, so it would drop every miter slot on load and on save (the
 * splined joint silently becomes a plain miter, and the next autosave loses the slots for good). So a v39 file must be refused by a v38 build.
 *
 * v40 (through splines spec §3, §6a, §7): a miter slot's `through?: true` (a through slot stores none of `stationFrom`, `station`,
 * `long`) and `material?: string`; document-level, no step (absent `through` means stopped). Harm a v39 build would do: its
 * `validateMiterSlots` drops a slot missing `station` or `long`, so every through slot vanishes on load and the next save
 * writes the part without it, and it rebuilds a slot from known keys only, so a stopped slot's `material` is dropped silently
 * and the spline reverts to the part's species. So a v40 file must be refused by a v39 build.
 *
 * v41 (keyed miters spec §3, §8): a part's `miterKeys?: MiterKey[]`, absent when none (never `[]`, never `undefined`); document-level,
 * no step (absent means no kerfs). A malformed entry is dropped (`validateMiterKeys`), a faulted well-formed one kept, ids repaired
 * per board. Harm a v40 build would do: `validateBoard` rebuilds each part from known keys only, so it would drop every miter key on
 * load and on save (the keyed joint silently reads unsupported again, and the next autosave loses the kerfs for good). So a v41 file
 * must be refused by a v40 build.
 *
 * v42 (biscuits spec §3, §4, §7): a miter slot's `biscuit?: '0' | '10' | '20'` (a STOPPED slot only; its floor is a circular arc) and a
 * hardware type's `biscuit?` marker; document-level, no step (absent means a plain slot / an ordinary type). Harm a v41 build would do:
 * its `validateMiterSlots` rebuilds each slot from known keys, so a biscuit slot would load as a plain flat-floored kerf (a different
 * shape, wrongly judged) and the next save would lose the size for good, and its `validateHardwareTypes` would drop the marker. So a
 * v42 file must be refused by a v41 build.
 *
 * v43 (butt biscuits spec §3, §4): a part's `biscuitSlots?: BiscuitSlot[]`, FACE biscuit slots, absent when none (never `[]`, never
 * `undefined`); document-level, no step (absent means none). A malformed entry is dropped (`validateBiscuitSlots`), a faulted
 * well-formed one kept, ids repaired in ONE scope with the part's miter slots. Harm a v42 build would do: `validateBoard` rebuilds
 * each part from known keys only, so it drops `biscuitSlots` on load with no warning; the next autosave erases them, the marked
 * type's count falls to the miter pairs (Buying under-buys), and BI-R17's delete protection lapses. So a v43 file must be refused
 * by a v42 build.
 *
 * v44 (face-frame biscuits spec §3, §4): the `'H9'` and `'FF'` biscuit sizes, on a miter slot's and a face slot's `biscuit` and on
 * a hardware type's `biscuit` marker; document-level, no step (absent means none, so a project with neither is unchanged but for
 * `version`). Harm a v43 build would do: its size gate (`BISCUIT_SIZES`) does not know them, so it would DROP every slot naming one
 * on load (and a marker's size), the next autosave erases them for good, and the joint they cut silently reads unsupported again.
 * So a v44 file must be refused by a v43 build.
 *
 * v45 (Dominos spec §3, §4, fu 899): a mortise's `domino` (one of the six `DOMINO_SIZES`) and a hardware type's `domino` marker;
 * document-level, no step (absent means none, so a project with neither is unchanged but for `version`). A Domino mortise is blind
 * and step-free: one naming a size that is through or stepped is DROPPED, as is one naming any other string. Harm a v44 build
 * would do: it reads each mortise and type from known keys only, so it drops both keys on load with no warning; the next autosave
 * erases them for good, every Domino joint turns back into cut stock, and the marked type into an unmarked one. So a v45 file
 * must be refused by a v44 build.
 *
 * v46 (DF 700 sizes spec, fu 916): eight more `DOMINO_SIZES` (the DF 700 range: 8x80, 8x100, 10x80, 10x100, 12x100, 12x140,
 * 14x100, 14x140) for the same two keys; document-level, no step. Harm a v45 build would do: its gate does not know them, so it
 * DROPS every mortise naming one and a marker's size on load, and the next autosave erases them for good. So a v46 file must be
 * refused by a v45 build.
 *
 * v47 (loose tenon material spec §3, fu 900): a mortise's `material`, a picked loose-tenon material on BOTH halves of a pair;
 * document-level, no step (absent means none, so a project without one is unchanged but for `version`). An unknown id or a
 * non-string drops the key, the mortise kept. Harm a v46 build would do: it rebuilds each mortise from known keys only, so it drops
 * `material` on load with no warning; the next autosave erases it, and every picked tenon turns back into part A's wood on the cut
 * list, in Buying and in the weight. So a v47 file must be refused by a v46 build.
 * v48 (round-ended mortises spec §3, fu 898): a mortise's `ends: 'round'`, round ends on BOTH halves of a shop-made loose tenon pair;
 * document-level, no step (absent means square). Another value, or `ends` on a stepped, tilted or twisted mortise, drops the
 * mortise; on a Domino the KEY is dropped (a Domino is round by its size). Harm a v47 build would do: it drops `ends` on load and the
 * next autosave erases it, so every round-ended tenon turns square in the drawings, the weight, the cut list and Plans, silently.
 * So a v48 file must be refused by a v47 build.
 * v49 (round-edged cut tenons spec §3, fu 926): a rect tenon's `ends: 'round'` (its section a stadium); document-level, no step
 * (absent means square). Another value, or `ends` on a haunched tenon, drops the tenon. Harm a v48 build would do: it rebuilds each
 * tenon field by field and drops `ends`, so the tenon turns square while its round mortise stays round, the tenon is no longer
 * seated and the joint reads as unheld (a support fault on a frame that was fine); the next autosave erases it. So a v49 file must
 * be refused by a v48 build.
 * v50 (fu 540): a saved view's `selection` (item ids, the order selected) and `xray`, kept as a PAIR: both present on a view saved
 * by a 50 build, both absent on an older view (which leaves the selection and X-ray alone when gone to); document-level, no step.
 * A non-array `selection` drops both keys, the view kept; non-strings are filtered out; `xray` is `true` only when stored `true`.
 * `selection` is a hint never repaired on load (inv 33, as `hidden`). Harm a v49 build would do: it rebuilds each view field by
 * field and drops both, and its next autosave erases them: every view silently forgets its selection and X-ray. So a v50 file must
 * be refused by a v49 build.
 * v51 (fu 479): a stretcher tenon's typed `depth` (RoundTenon.depth), absent on every older tenon (the default, to the leg's axis);
 * document-level, no step. Harm a v50 build would do: it rebuilds each tenon field by field and drops `depth`, and its next autosave
 * erases it; the next Fit then bores the socket to the axis again, silently undoing the typed depth. So a v51 file must be refused
 * by a v50 build.
 * v52 (fu 677): a hardware type's `dowel` marker (a diameter, inches), absent on every older type; document-level, no step. Harm a
 * v51 build would do: it rebuilds each type field by field and drops `dowel`, and its next autosave erases it; the type stays as an
 * ordinary one, so its derived `Dowel joints` line goes and Buying silently buys no dowels. So a v52 file must be refused by a v51
 * build.
 * v53 (hardware weight spec §1, fu 522, 557): two fields, two harms. (a) A hardware type's `weight` (POUNDS per piece, finite and > 0;
 * absent = no weight, never stored 0); an invalid one drops the FIELD, the type kept. Harm a v52 build would do: `validateHardwareTypes`
 * rebuilds each type field by field and drops `weight`, and its next autosave erases it: every total silently goes back to `not
 * counting <type>` with the user's numbers lost. (b) `stock.glueWidth` / `stock.glueLength` (inches, the glue-up allowances; absent or
 * outside [0, 1) / [0, 12) → the defaults, as `kerf`). Harm a v52 build would do: its loader rebuilds `stock` key by key
 * (`stock: { kerf }`), dropping both; the next autosave erases them and Buying's glue-up strips silently change size. Document-level, no step
 * (absent means no weight / the defaults). So a v53 file must be refused by a v52 build.
 * v54 (fu 600, ruling R1): a hardware type's `cam: true` marker, ONE per document (a later one loses it, the type kept), absent on
 * every older type; document-level, no step. Harm a v53 build would do: `validateHardwareTypes` rebuilds each type field by field
 * and drops `cam`, and its next autosave erases it; the type stays as an ordinary one, so its derived `Cam locks` line silently
 * vanishes from the cut list, Buying and the weight. So a v54 file must be refused by a v53 build.
 * v55 (fu 666): a hardware link's `per` (one item per N holes of its row: an integer in [2, HARDWARE_COUNT_MAX], only on an entry with
 * `row`), absent on every older entry (absent = per hole); a malformed one (or any on a typed entry) drops the ENTRY, as `count`;
 * document-level, no step. Harm a v54 build would do: `validateHardware` rebuilds each entry field by field and drops `per`, and its
 * next autosave erases it: `1 per 4 holes` reloads as `1 per hole`, a silent overcount (4x for 4) on the cut list, Buying and the
 * weight. So a v55 file must be refused by a v54 build.
 * v56 (spec `2026-12-13-sloyd-schema56-chamfer-legs-wedge-wood-design.md`): two fields, two harms, argued separately; document-level,
 * no step (absent means none). (a) fu 892: a chamfer PROFILE's `depth`, its leg down the edge (> 0; equal to `size` it loads without
 * the key). Harm a v55 build would do: `validateProfiles` rejects `depth` on any kind but a thumbnail, so it DROPS the whole chamfer,
 * silently, and its next autosave loses it for good. (b) fu 1053: a wedged rect tenon's `wedgeMaterial` (a material id; unknown drops
 * the key) and `wedgeFat` (> 0), only beside the wedge group. Harm a v55 build would do: `validateRectTenons` rebuilds the tenon
 * field by field and drops both: walnut wedges turn back into the part's wood on the cut list, in Buying and in the weight, a typed
 * fat end turns back to Auto, silently, and its next autosave loses both. So a v56 file must be refused by a v55 build.
 * v57 (spec `2026-12-13-sloyd-drawbore-pins-design.md`, fu 711, D10): a drawbore pin's bore on each half of a mortise and tenon
 * joint, a rect tenon's `pinDiameter`/`pinAt` (both or none) and a mortise's `pinDiameter`/`pinAt`/`pinFrom` (all three or none),
 * each with an optional `pinOffset` (D11: the tenon's across its width, the mortise's along its long span; finite, non-zero, only
 * beside its group), and the mortise's optional `pinDepth` (stopped pin spec `2026-12-13-sloyd-stopped-pin-design.md` S1, S2, fu 1058:
 * a STOPPED pin's depth from its `pinFrom` face, finite and > 0, only beside the group; absent = right through; added before 57
 * shipped, so no bump: no deployed build ever wrote or read a 57 file); a partial or malformed group, or an offset that is not, drops the ENTRY (the wedge rule); field-only, no step (absent means unpinned). Harm a v56 build would
 * do: `validateRectTenons` and `validateMortises` rebuild each tenon and mortise from known keys and drop both pin groups (and a
 * stopped pin's depth), so a drawbored joint is quietly unpinned (its bores vanish from the model, the drawings and the plans, silently) and its next autosave
 * loses them for good. So a v57 file must be refused by a v56 build.
 * v58 (spec `2026-12-13-sloyd-two-pins-design.md`, fu 1063, T1, T2): a PAIR of drawbore pins, a rect tenon's and a mortise's
 * optional `pinSpacing` (finite, > 0, only beside the pin group; centre to centre, across the tenon's width / along the mortise's
 * long span, symmetric about the `pinOffset` centre; absent = one pin); a malformed one, or one without its group, drops the ENTRY
 * (the pin group's rule); field-only, no step (absent means one pin). Harm a v57 build would do: `validateRectTenons` and
 * `validateMortises` rebuild each tenon and mortise from known keys and drop `pinSpacing`, so a two-pin joint quietly loads as one
 * pin at the pair's centre, still reads drawbored, and its next autosave loses the second pin for good. So a v58 file must be
 * refused by a v57 build.
 * v59 (spec `2026-12-13-sloyd-pin-stagger-design.md`, fu 1064, G1, G2): a STAGGERED pair of drawbore pins, a rect tenon's and a
 * mortise's optional `pinStagger` (finite, non-zero, signed, only beside `pinSpacing`; the pair's `+` bore that much farther along
 * the pin axis than its `−` bore, `pinAt` the midpoint; absent = in line); a malformed one, or one without a spacing, drops the
 * ENTRY (the pin group's rule); field-only, no step (absent means in line). Harm a v58 build would do: `validateRectTenons` and
 * `validateMortises` rebuild each tenon and mortise from known keys and drop `pinStagger`, so a staggered pair quietly loads in
 * line at its midpoint, still reads drawbored, gives in-line bench marks, and its next autosave loses the stagger for good. So a
 * v59 file must be refused by a v58 build.
 * v60 (spec `2026-12-13-sloyd-peg-wood-design.md`, fu 1067, P1, P2): the pegs' wood, a mortise's optional `pegMaterial` (a solid
 * material id, only beside the pin group); a non-string one, or one without the group, drops the ENTRY (the pin group's rule), an
 * unknown or sheet id drops the KEY, the mortise kept (a loose tenon `material`'s rule); field-only, no step (absent means no pick).
 * Harm a v59 build would do: `validateMortises` rebuilds each mortise from known keys and drops `pegMaterial`, so a pegged joint
 * quietly loads with the default wood, and its next autosave loses the pick for good. So a v60 file must be refused by a v59 build.
 * v61 (spec `2026-12-14-sloyd-stored-glue-up-design.md`, fu 556): a part's or a Shape's optional `glueUp: { strips }` (an integer
 * 2..24; anything else drops the key, never the part; kept but ignored on end grain and sheet goods). No step: an absent field is a
 * part with no stored glue-up. Harm a v60 build would do: `validateSharedFields` rebuilds the shared fields key by key and drops
 * `glueUp`, and the next autosave erases every stored glue-up silently. So a v61 file must be refused by a v60 build.
 * v62 (spec `2026-12-14-sloyd-pointed-bottoms-design.md`, fu 334): a hole row's optional `point: true` (a twist bit's 118° cone
 * past the full-diameter depth; any other value drops the ROW; kept on a row that cannot use it). No step: an absent key is a flat
 * row. Harm a v61 build would do: `validateHoleRows` rebuilds each row key by key and drops `point`, and the next autosave makes
 * every pointed hole flat silently, so a point that breaks through the back stops saying so. So a v62 file must be refused by a v61 build.
 * v63 (spec `2026-12-14-sloyd-brad-point-design.md`, fu 1081): a hole row's `point` may also be `'brad'` (a brad-point bit's flat
 * floor and centre spur). No step. Harm a v62 build would do: its loader keeps `point` only as `true` and drops the WHOLE ROW for
 * any other value, so every brad-point hole vanishes on load and the next autosave erases it. So a v63 file must be refused by a v62 build.
 */
/**
 * v64 (fu 573, plugs spec §2): `HoleRow.plug` (`true`, on a counterbore only) marks a counterbore taking a wood plug; the
 * cut list derives the plugs (`plugs.ts`), nothing counted is stored. No step. Harm a v63 build would do: its loader rebuilds
 * each row from the keys it knows, so `plug` is silently dropped and the next autosave erases every plug. So a v64 file must
 * be refused by a v63 build.
 */
/**
 * v65 (fu 572, far-side counterbore spec §3): a through row with an entry head may carry `exitHead` / `exitHeadDiameter` /
 * `exitHeadDepth`, a counterbore at its exit. No step. Harm a v64 build would do: `validateHoleRows` rebuilds each row key by
 * key and drops the three exit keys without a word, so it drills a plain exit and the next autosave erases the far-side
 * counterbore. So a v65 file must be refused by a v64 build.
 */
/**
 * v66 (fu 1093, bolt length spec §1): a hardware type may carry `bolt: { size, length }`, the declared bolt the Bolt and nut
 * preset made it for; a Holes row whose linked bolt no longer fits says so. No step. Harm a v65 build would do: it rebuilds each
 * type from the keys it knows, drops `bolt` without a word, and its next autosave erases the declaration for good, so a bolt the
 * part outgrew is never flagged again and the wrong bolts get bought. So a v66 file must be refused by a v65 build.
 */
/**
 * v67 (fu 1084, plug wood spec §2): a plugged row may carry `plugMaterial`, the plugs' solid wood (absent: the part's own). No
 * step. Harm a v66 build would do: `validateHoleRows` rebuilds each row key by key and drops `plugMaterial` without a word, so
 * the Plugs block quietly goes back to the part's wood and the next autosave erases the pick for good. So a v67 file must be
 * refused by a v66 build.
 */
/**
 * v68 (fu 1087, exit plug spec §3): a row's far-side counterbore may carry `exitPlug: true`, a plug blank per hole in the Plugs
 * block; `plugMaterial` is kept beside either plug. No step. Harm a v67 build would do: `validateHoleRows` rebuilds each row
 * key by key and drops `exitPlug` without a word, so the far plugs leave the cut list and the next autosave erases them. So a
 * v68 file must be refused by a v67 build.
 */
/**
 * v69 (fu 331, open holes spec §3): a plain row may carry `open: true`, each hole then crossing ONE edge of its face as an
 * intended notch. No step. Harm a v68 build would do: `validateHoleRows` rebuilds each row key by key and drops `open` without
 * a word; every notch then loads as a `breaks-out` fault and the next autosave erases the flag for good. So a v69 file must be
 * refused by a v68 build.
 */
/**
 * v70 (fu 449, tapered sockets spec §3): a plain hole row (no head, point or open edge) and a round tenon may carry `taper`, the
 * included angle in degrees (`0 < taper ≤ 20`): a reamed socket and its tapered tenon. No step. Harm a v69 build would do:
 * `validateHoleRows` and `validateTenons` rebuild key by key and drop `taper` without a word, so the joint draws straight, Bore
 * leg sockets re-bores from the top, and the next autosave erases the angle. So a v70 file must be refused by a v69 build.
 */
/**
 * v71 (fu 1082, bit angle spec §2): a pointed row (`point: true`) may carry `pointAngle`, the twist bit's included angle, 135 or 90
 * (absent is 118°). No step. Harm a v70 build would do: `validateHoleRows` rebuilds each row key by key and drops `pointAngle`
 * without a word, so every 135° and 90° hole loads as 118°, its tip and its `too-deep` verdict change silently, and the next
 * autosave erases the angle. So a v71 file must be refused by a v70 build.
 */
/**
 * v72 (fu 1099 (b), wedged round tenons spec §3): a round tenon may carry ONE wedge kerf (`wedges: 1`, `wedgeDepth`, `wedgeKerf`,
 * `wedgeSpread`: all four or none) and the wedge's `wedgeMaterial`/`wedgeFat`. No step. Harm a v71 build would do: `validateTenons`
 * rebuilds each tenon key by key and drops the group without a word, so the kerf vanishes from every drawing, the cut list and
 * Buying lose the wedge, and the next autosave erases it. So a v72 file must be refused by a v71 build.
 */
/**
 * v73 (fu 1099 (h), wedge angle spec §4): a wedged round tenon's kerf may turn about the axis, `wedgeAngle` (degrees, stored to 0.1°,
 * folded into (-45°, 45°], absent when |a| < 0.05), only beside the wedge group. No step. Harm a v72 build would do: `validateTenons`
 * rebuilds each tenon key by key and drops `wedgeAngle` without a word, so every turned kerf loads square to its spread, the
 * drawings, the cut list's wedge and the weight change silently, and the next autosave erases the angle. So a v73 file must be
 * refused by a v72 build.
 */
/**
 * v74 (fu 1099 (d), round pins spec R9): a round tenon may carry a pin (`pinDiameter`, `pinAt`, `pinAcross`) and a hole row a
 * socket pin (`pinDiameter`, `pinAt`, `pinAcross`, `pinFrom`), each all or none (a malformed group drops its entry). No step.
 * Harm a v73 build would do: `validateTenons` and `validateHoleRows` rebuild key by key and drop the pins without a word, so the
 * joint quietly unpins, the bores vanish from every drawing, and the next autosave erases them. So a v74 file must be refused.
 */
/**
 * v75 (fu 1108, round pegs spec D2): a pinned socket row may carry `pegMaterial`, its peg's picked wood (a known solid id, only
 * beside the pin group; otherwise the KEY is dropped, the row kept). No step: absent, the pegs are the socketed part's wood.
 * Harm a v74 build would do: `validateHoleRows` rebuilds the pin group from its four keys and drops `pegMaterial` without a word,
 * then `pruneMaterials` drops the wood if nothing else uses it, so the pegs silently turn back into the socketed part's wood and
 * the next autosave erases the pick. So a v75 file must be refused.
 *
 * v76 (fu 1106, staked pins spec K2–K4): a socket pin may carry `pinDepth` (a STOPPED bore, finite > 0, only beside the group; else
 * the ROW is dropped) and a round tenon's pin `pinTurn` and `pinTilt` (an OBLIQUE bore, degrees, the turn in (−45, 45], |tilt| < 45,
 * only beside the group; else the TENON is dropped). No step: absent, a pin is today's square through pin.
 * Harm a v75 build would do: `validateHoleRows` and the round tenon validator rebuild the pin groups from their known keys and drop
 * the stop and the angles without a word, so a staked leg's pin reads as a square through pin: its tenon bore is drawn square, the
 * seat's bore runs out of the far edge, the joint reads misaligned, and the next autosave erases them. So a v76 file must be refused.
 * v77 (fu 487/499, proud ends spec §4.1): `stock.proud` (inches, the proud allowance; absent or outside [0, 1/4") → 0, as `kerf`).
 * Document-level, no step (absent means off). Harm a v76 build would do: its loader rebuilds `stock` key by key and drops `proud`;
 * the next autosave erases it, and the cut list, Buying and nesting silently go back to flush sizes: every jointed part bought and
 * cut short of proud. So a v77 file must be refused by a v76 build.
 * v78 (fu 893, ramp stops spec D6, D7): a chamfer profile may carry `runout: 'ramp'` (hand-cut ramp stops; only on a chamfer
 * whose run has a station end, else the PROFILE is dropped). No step: absent, a stop is the router's run-out.
 * Harm a v77 build would do: `validateProfiles` rebuilds a chamfer from its known keys and drops `runout` without a word, so
 * the model shows the router's cone where the user chose a ramp (different wood past every stop: the ramp reaches 2 × the leg,
 * the cone 0.433" on a 1/4" chamfer), and the next autosave erases the choice. So a v78 file must be refused by a v77 build.
 * v79 (fu 265, project prices spec D8): the document's `prices` (a project's own price per material; malformed entries, unknown
 * materials and later duplicates DROPPED, a non-array `[]`). No step: absent, a project has no prices of its own.
 * Harm a v78 build would do: its loader rebuilds the document field by field and drops `prices` without a word, so the project
 * reopens priced at the browser's prices and the next autosave erases the project's. So a v79 file must be refused by a v78 build.
 * v80 (fu 1134 (a), lamb's tongue spec T7): a chamfer profile may carry `runout: 'tongue'` (lamb's tongue stops; the ramp's rules).
 * No step. Harm a v79 build would do: its `validateProfiles` DROPS the whole chamfer for any `runout` other than 'ramp', so the
 * project reopens with the chamfer gone and the next autosave erases it. So a v80 file must be refused by a v79 build. From 80 an
 * unknown `runout` STRING refuses the project (content-keyed, `refuseProfile`), so a later stop kind needs no bump.
 * v81 (fu 1136 (a), piece prices spec P3): a `prices` entry may carry `size` (a solid's price per board of that size; malformed
 * sizes, sized entries on a sheet good and later duplicates of a material and size DROPPED). No step. Harm a v80 build would do:
 * its `validatePrices` ignores `size` and keeps the FIRST entry per material, so a sized price becomes that material's price per
 * board foot (a per-board price billed per bd ft, silently) or shadows the real one, and the next autosave writes it back so. So a
 * v81 file must be refused by a v80 build.
 * v82 (fu 365, recesses spec R1, R2): a curve may carry `recess` ({ face, depth }: routed that deep into that face of `through`;
 * a malformed one, or one on any form but a handhold's, DROPS THE CURVE). No step. Harm a v81 build would do: its
 * `validateCurveCuts` keeps the curve and drops the unknown key, so the recess is cut RIGHT THROUGH the part, silently, and the
 * next autosave writes it back so. So a v82 file must be refused by a v81 build.
 * v83 (fu 1150 (c), cut-outs spec C9): a recess may also sit on a cut-out's form (a rounded rectangle, `cutoutFields`): a
 * POCKET. No step. Harm a v82 build would do: its `validateCurveCuts` keeps a recess only on a handhold's form, so it DROPS a
 * pocket's whole curve, silently, and the next autosave writes the part without it. So a v83 file must be refused by a v82 build.
 * v84 (fu 1158 (a), pocket floors spec F1, F12): a recess may carry `floor` (its floor's radius, finite and > 0; a malformed one
 * DROPS THE CURVE, as a malformed recess). No step. Harm a v83 build would do: its `validateCurveCuts` rebuilds the recess as
 * { face, depth }, so a rounded floor is cut FLAT, silently, and the next autosave writes it back so. So a v84 file must be
 * refused by a v83 build.
 * v85 (fu 1154 (a), square corners spec S8): a cut-out's form may have SQUARE corners (four lines, `cutoutFields` radius 0),
 * and so may a pocket. No step. Harm a v84 build would do: its `cutoutFields` reads no four-line loop, so its
 * `validateCurveCuts` DROPS a square pocket's whole curve, silently, and the next autosave writes the part without it (a through
 * one it keeps as a plain curve). So a v85 file must be refused by a v84 build.
 * v86 (fu 475, diagonal stretchers spec D1, D6): a level part's `swing`, its angle in plan past its quarter turn. No step; a
 * swing that is not finite, is 0, is past 45° or sits on an upright part is dropped, the part kept. Harm a v85 build would do: it
 * rebuilds a part field by field and drops `swing`, so every diagonal part snaps square to its frame, its joints come apart, and
 * the next autosave erases the angle. So a v86 file must be refused by a v85 build.
 * v87 (fu 478, fitted shoulders spec F1): a round tenon's `slopeWidth` and `slopeThickness` (its shoulder cut to a leg's face; a
 * malformed one DROPS THE TENON, as a pin group). No step. Harm a v86 build would do: its `validateTenons` rebuilds a tenon key by
 * key and drops both, so a fitted rung's shoulders turn square and run into its legs, and the next autosave erases the cut. So a
 * v87 file must be refused by a v86 build.
 * v88 (fu 615, 617, placed dimensions 2 spec P1): a placed dimension's `view`, and its `axis: 'aligned'`. No step; a `view` that is not
 * one is dropped, the dimension kept. Harm a v87 build would do: its `validateDimensions` DROPS an aligned dimension for its unknown axis
 * and rebuilds the rest without `view`, both silently, and the next autosave erases them. So a v88 file must be refused by a v87 build.
 * v89 (fu 1204, angle dimensions spec V1): a placed dimension that is an angle (`axis: 'angle'`, a third anchor `apex`). No step; one
 * with a malformed anchor is dropped. Harm a v88 build would do: its `validateDimensions` DROPS every angle for its unknown axis, silently,
 * and the next autosave erases them. So a v89 file must be refused by a v88 build.
 * v90 (fu 500, sliding dovetails spec S1): a cut's `undercut` and a rect tenon's `flare`, the slopes of a sliding dovetail's socket and
 * tail. No step; one not in (0, 1] DROPS THE ENTRY. Harm a v89 build would do: its `validateCuts` and `validateRectTenons` rebuild both
 * field by field and drop the slopes, silently, so the socket is a plain dado and the tail a square tenon as thick as its tip, wider than
 * that dado; the next autosave erases the joint. So a v90 file must be refused by a v89 build.
 * v91 (fu 616, dimension placing spec): a placed length's `offset` (how far its line stands off its points in the viewport) and `row` (the
 * row it asks for on the sheet). No step; one that is malformed drops the KEY alone. Harm a v90 build would do: its `validateDimensions`
 * rebuilds the entry without either, silently, and the next autosave erases a layout set by hand (v88's `view` argument). So a v91 file
 * must be refused by a v90 build.
 * v92 (fu 750, 753, flared mortises spec M1 to M3): a mortise's `flare`, how much further each long end lies out at its far end. No step; one
 * that is no length over 0, or beside a step, round ends or a `domino`, DROPS THE ENTRY. Harm a v91 build would do: its `validateMortises`
 * rebuilds each mortise from the keys it knows, so the flare goes silently and the next autosave erases it. So a v92 file must be refused by
 * a v91 build.
 * v93 (fu 1232 (b), glass spec G2): the built-in material `glass`. No step. Harm a v92 build would do: it does not know the id, so
 * `validateSharedFields` loads every pane as PINE, silently, and the next autosave writes it back so. So a v93 file must be refused by
 * a v92 build.
 */
export const CURRENT_VERSION = 93;

export class DocumentError extends Error {
  /**
   * Set when this error represents the user backing out of a picker
   * (e.g. cancelling the file-open dialog) rather than a genuine failure.
   * Callers should branch on this field, not on the message text — the
   * message is prose for humans and is not a stable contract.
   */
  readonly cancelled: boolean;

  constructor(message: string, options: { cancelled?: boolean } = {}) {
    super(message);
    this.name = 'DocumentError';
    this.cancelled = options.cancelled ?? false;
  }
}

// Exported so store.ts can mint a cut id the same way validateCuts re-mints
// one for a cut missing (or duplicating) an id on load — a monotonic
// counter, not a `Date.now()` + array-length scheme, because the latter can
// repeat: add a cut, remove it (array length back to 0), add another within
// the same millisecond, and both would get the same id. The `b_` prefix is
// cosmetic; validateCuts already hands cut ids this same generator.
export { nextId };

/**
 * The id this thing keeps, or a fresh one if it is missing or ALREADY TAKEN.
 *
 * The one home for the id-uniqueness rule, called by `validateBoard`,
 * `validateGuides` and `validateCuts` (follow-ups 97 and 131). `validateCuts`
 * had it inline first and the other two did not have it at all, which is the
 * gap this closes: `validateBoard` minted only when an id was MISSING, so two
 * boards both arriving as `id: 'a'` both kept it. That is not cosmetic —
 * `buildNesting`'s tiebreak (`a.id.localeCompare(b.id)`) needs a total order or
 * the sheet layout can reorder between renders, `SheetLayout` keys its groups by
 * board id, and for guides a duplicate makes `removeGuide` delete two rows at
 * once.
 *
 * THE FIRST OCCURRENCE KEEPS ITS ID; later duplicates are re-minted. Re-minting
 * ALL of them would satisfy every distinctness test just as well and would
 * quietly rewrite the ids in every file that was already correct — so the tests
 * pin the survivor by its literal value, not just the set's size.
 *
 * Re-minting a duplicate is safe precisely because nothing INSIDE a document
 * references a board or guide id: `Board.cuts` is inline and `GuidePoint` is
 * `{ id, at }`. Every id lookup in the app (`selectedIds`, `grabbed.owner.id`,
 * the `find` calls in the store and the viewport) reads runtime state that is
 * set after a load, so a re-mint cannot leave a dangling reference. A future
 * field that points at a board BY ID would break that and would need this to
 * become a two-pass rewrite instead.
 *
 * An id containing '/', the occurrence-path separator, is treated as taken
 * (assemblies spec §2.2).
 *
 * `seen.add` happens HERE rather than at the call sites. A caller that forgets
 * it turns the whole rule into a no-op — every id looks unseen — and no test
 * of the caller's own behaviour would notice.
 *
 * Not needed at creation time, unlike the four-place name enforcement of
 * invariant 8: `nextId` is a monotonic counter (see its comment) and import
 * replaces a document rather than merging into one, so load is the only place
 * two ids can collide.
 */
function takeId(raw: unknown, seen: Set<string>): string {
  const id = typeof raw === 'string' && raw && !raw.includes('/') && !seen.has(raw) ? raw : nextId();
  seen.add(id);
  return id;
}

/**
 * The id of an entry other entries REFERENCE by id (band types by `Band.type`, hardware types by `HardwareUse.type`): `takeId`
 * but for `/`. A `/` separates OCCURRENCE paths, and a type id never stands in one, so re-minting it only left every use of the
 * type dangling (code review L8). A duplicate is still re-minted (the first keeps the id, so every use means the first, and the
 * later type keeps its name and price under a new id: the banding and hardware specs' §2.3), and a missing id is minted.
 */
function takeRefId(raw: unknown, seen: Set<string>): string {
  if (typeof raw === 'string' && raw && !seen.has(raw)) {
    seen.add(raw);
    return raw;
  }
  return takeId(raw, seen);
}

/**
 * A board with defaults filled in. Deliberately unaware of the document, so
 * it cannot deduplicate its own name — the caller must pass a name through
 * uniqueName (see store.addBoard / store.duplicateBoard) or accept that the
 * default 'Board' may collide.
 */
export function createBoard(partial: Partial<Board> = {}): Board {
  return {
    id: nextId(),
    name: 'Board',
    length: 24,
    width: 5.5,
    thickness: 0.75,
    position: [0, 0, 0],
    rotation: 0,
    posture: 'flat',
    grain: 'length',
    material: DEFAULT_MATERIAL,
    cuts: [],
    angleCuts: [],
    holes: [],
    curves: [],
    profiles: [],
    bands: [],
    cornerRule: 'long',
    hardware: [],
    ...partial,
  };
}

export function createDocument(name = 'Untitled'): FlatDocument {
  return {
    version: CURRENT_VERSION,
    name,
    units: { display: 'imperial-fractional', precision: 16 },
    stock: { kerf: DEFAULT_KERF, glueWidth: DEFAULT_GLUE_WIDTH, glueLength: DEFAULT_GLUE_LENGTH, proud: DEFAULT_PROUD },
    guides: [],
    views: [],
    dimensions: [],
    boards: [],
    instances: [],
    definitions: [],
    shapes: [],
    materials: [],
    bandTypes: [BUILT_IN_BAND],
    hardwareTypes: [],
    hardware: [],
    prices: [],
  };
}

/**
 * A guide point at a world position. Unlike createBoard this needs no
 * dedupe step from its caller — a guide has no name to collide.
 */
export function createGuide(at: [number, number, number]): GuidePoint {
  return { id: nextId(), at: [at[0], at[1], at[2]] };
}

const VALID_ROTATIONS = [0, 90, 180, 270];
const VALID_POSTURES: Posture[] = ['flat', 'on-edge', 'upright'];
const VALID_GRAINS: Grain[] = ['length', 'width', 'thickness'];

function isPositiveFinite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

const VALID_DIMENSIONS: Dimension[] = ['length', 'width', 'thickness'];
const VALID_FROMS: CutFrom[] = ['min', 'max'];

/**
 * The well-formed rectangular cuts, with unique ids.
 *
 * A cut a shrink has left past the board (an offset past its end, a width over it, a depth deeper than the face, stops that
 * now cross or outrun the across dimension) is KEPT exactly as stored, as every other feature's later fault is (code review
 * R4 (C), the user's ruling 2026-11-22; fu 178: shrinking a part and growing it back is ordinary sizing, and dropping the cut
 * would lose the joint). `cutRemovesNothing` is how every reader treats one. This loader used to clamp them, so a reload
 * deleted or narrowed what the session still had.
 *
 * Dropped: a malformed cut (an unknown dimension or side, a non-finite offset, width or depth), a width or depth that is not
 * positive, a cut whose `across` is its own `face` (unrepresentable through the panel), and a cut that would remove ALL the
 * stock, judged on its box clipped to the board — there is no nearest legal cut for that one, and a board coming back whole
 * is unmistakable where a board coming back invisible is not. A negative offset reads as 0 (the panel's own minimum).
 */
/** A sliding dovetail's stored slope (sliding dovetails spec S1; a cut's `undercut`, a rect tenon's `flare`): in (0, 1]. */
const undercutOk = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1;

function validateCuts(raw: unknown, board: Pick<Board, Dimension>): Cut[] {
  if (!Array.isArray(raw)) return [];
  const out: Cut[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const c = item as Record<string, unknown>;

    const face = c.face as Dimension;
    const across = c.across as Dimension;
    if (!VALID_DIMENSIONS.includes(face) || !VALID_DIMENSIONS.includes(across)) continue;
    if (face === across) continue;
    if (!VALID_FROMS.includes(c.from as CutFrom)) continue;
    if (!['offset', 'width', 'depth'].every(
      (k) => typeof c[k] === 'number' && Number.isFinite(c[k]),
    )) continue;

    const posDim = board[positionAxisOf(face, across)];
    const faceDim = board[face];

    const offset = Math.max(0, c.offset as number);
    const width = c.width as number;
    const depth = c.depth as number;
    if (width <= 0 || depth <= 0) continue;
    // A sliding dovetail's socket (spec S1; schema 90, fu 500): a bad slope drops the ENTRY, never the key alone (which would
    // quietly turn the joint into a plain dado).
    if (c.undercut !== undefined && !undercutOk(c.undercut)) continue;

    // Defaulted, not refused, like stock.kerf: a missing or bogus stop is "no
    // stop", which is what every pre-v7 cut means. A pair that leaves no length
    // is dropped like a zero-width cut — never clamped toward each other,
    // because no nearest legal value keeps both numbers and guessing which stop
    // to shorten moves the mortise.
    // A stop pair that now leaves no length is KEPT, as an offset past the end is: the cut removes nothing until the part
    // grows back (R4 (C)).
    const stopOf = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
    const stopMin = stopOf(c.stopMin);
    const stopMax = stopOf(c.stopMax);

    // The cut's box, clipped to the board, is the whole board: full depth, the full position axis, and — only when neither
    // end is stopped — the full across axis.
    if (depth >= faceDim && offset === 0 && width >= posDim &&
        stopMin === 0 && stopMax === 0) continue;

    // Scoped to THIS board's `seen`, not the document's: `Properties.tsx` keys
    // CutRow by cut id within one board and the store looks a cut up by
    // (boardId, cutId), so two boards may each carry a cut called 'c1' and
    // neither is wrong.
    const id = takeId(c.id, seen);
    out.push({ id, face, from: c.from as CutFrom, across, offset, width, depth, stopMin, stopMax, ...(c.undercut !== undefined ? { undercut: c.undercut as number } : {}) });
  }
  return out;
}

/**
 * The well-formed angle cuts out of raw data, in order (angle-cuts spec §2.3).
 * Dropped, never clamped: equal stations, a non-finite number, `along === face`,
 * an unknown dimension or side. A missing or unknown `kind` is DERIVED
 * (`deriveKind`), not dropped — the geometry is good and only the word is
 * missing. A cut that removes nothing is KEPT (unlike fu 178): keeping it loses
 * nothing and restores the cut if the part grows back. Ids are scoped to this
 * board, or this shape (invariant 33). Schema 25: a present `across` that is
 * malformed (a rise not finite and > 0, a rise above 1 + 1e-9 — past the 45°
 * lean bound —, a bad `from`, or on anything but an end miter, judged on the
 * RESOLVED kind) drops the cut; a good one is rebuilt
 * field by field, and an absent one stores no key.
 */
function validateAngleCuts(raw: unknown, board: Pick<Board, Dimension>): AngleCut[] {
  if (!Array.isArray(raw)) return [];
  const out: AngleCut[] = [];
  const seen = new Set<string>();
  const finitePair = (q: unknown): q is [number, number] =>
    Array.isArray(q) && q.length === 2 && q.every((v) => typeof v === 'number' && Number.isFinite(v));
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const c = item as Record<string, unknown>;
    const face = c.face as Dimension;
    const along = c.along as Dimension;
    if (!VALID_DIMENSIONS.includes(face) || !VALID_DIMENSIONS.includes(along) || face === along) continue;
    if (!VALID_FROMS.includes(c.from as CutFrom) || !VALID_FROMS.includes(c.alongFrom as CutFrom)) continue;
    const p = c.points;
    if (!Array.isArray(p) || p.length !== 2 || !finitePair(p[0]) || !finitePair(p[1])) continue;
    const points: AngleCut['points'] = [[p[0][0], p[0][1]], [p[1][0], p[1][1]]];
    if (points[0][0] === points[1][0]) continue;
    // Finite inputs can still overflow (stations 1e-308 apart, values near ±1e308). keptHalfSpace and
    // zeroStation divide by the station span or the slope, so a line whose slope or span is not finite
    // has no geometry to keep (an overflowed span even gives a finite slope, x / Infinity = 0). This
    // does NOT bound depthAt, which multiplies (q2 − q1)(s − s1) before dividing: a finite but huge
    // slope can still overflow there at a far station — reachable only from a hand-edited file.
    const ds = points[1][0] - points[0][0];
    if (!Number.isFinite(ds) || !Number.isFinite((points[1][1] - points[0][1]) / ds)) continue;
    const base = { face, from: c.from as CutFrom, along, alongFrom: c.alongFrom as CutFrom, points };
    const kind = ANGLE_KINDS.includes(c.kind as AngleKind) ? (c.kind as AngleKind) : deriveKind(base, board);
    let across: AngleCut['across'];
    if (c.across !== undefined) {
      const a = c.across as Record<string, unknown> | null;
      if (kind !== 'miter' || face !== 'length' || typeof a !== 'object' || a === null) continue;
      if (typeof a.rise !== 'number' || !Number.isFinite(a.rise) || a.rise <= 0 || !VALID_FROMS.includes(a.from as CutFrom)) continue;
      // Under the 45° lean bound a level cut's across slope never exceeds 1 (tan 45°): a steeper one is no level cut.
      if (a.rise > 1 + 1e-9) continue;
      across = { rise: a.rise, from: a.from as CutFrom };
    }
    // The id is taken only once the cut is known to be kept, so a dropped cut never claims one (inv 33).
    out.push({ id: takeId(c.id, seen), kind, ...base, ...(across ? { across } : {}) });
  }
  return out;
}

/**
 * Hole rows (holes spec §2.3), in order. Dropped, never clamped: a non-finite number; diameter ≤ 0; a numeric depth ≤ 0
 * or a depth that is neither a number nor 'through'; a count that is not an integer from 1 to HOLE_COUNT_MAX; a negative
 * station, pitch or inset; along === face; an unknown dimension or side. A FAULTED but well-formed row (holeFaults) is
 * KEPT: no stored value changes on load. Ids are scoped to this board, or this shape (invariant 33).
 */
function validateHoleRows(raw: unknown, known: ReadonlySet<string> = BUILT_IN_MATERIAL_IDS): HoleRow[] {
  if (!Array.isArray(raw)) return [];
  const out: HoleRow[] = [];
  const seen = new Set<string>();
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const r = item as Record<string, unknown>;
    const face = r.face as Dimension;
    const along = r.along as Dimension;
    if (!VALID_DIMENSIONS.includes(face) || !VALID_DIMENSIONS.includes(along) || face === along) continue;
    if (![r.from, r.alongFrom, r.acrossFrom].every((f) => VALID_FROMS.includes(f as CutFrom))) continue;
    if (!finite(r.diameter) || r.diameter <= 0) continue;
    if (r.depth !== 'through' && !(finite(r.depth) && r.depth > 0)) continue;
    if (!Number.isInteger(r.count) || (r.count as number) < 1 || (r.count as number) > HOLE_COUNT_MAX) continue;
    if (![r.station, r.pitch, r.inset].every((v) => finite(v) && v >= 0)) continue;
    // Schema 23 (angled holes spec §3.3): a tilt is a finite slope, zero is no tilt, and the row stays inside the bound
    // (withinTiltBound, the ONE bound: each |slope| <= 1, resultant <= 1 = 45 degrees, within lean's 1e-9). A malformed or out-of-bound one
    // drops the ROW, never clamps.
    const tilts: { tiltAlong?: number; tiltAcross?: number } = {};
    let badTilt = false;
    for (const k of ['tiltAlong', 'tiltAcross'] as const) {
      const t = r[k];
      if (t === undefined) continue;
      if (!finite(t)) { badTilt = true; break; }
      if (t !== 0) tilts[k] = t;
    }
    if (badTilt || !withinTiltBound(tilts.tiltAlong ?? 0, tilts.tiltAcross ?? 0)) continue;
    // Schema 30 (counterbores spec §3.2): any head key present is carried to headProblem, which drops the ROW (never
    // clamps) when the head is illegal; a head key without `head` is malformed, so it never survives as a stray.
    // Schema 65 (fu 572): the three exit keys ride along with them, so `headProblem` judges the exit too.
    const heads: Pick<HoleRow, 'head' | 'headDiameter' | 'headDepth' | 'headAngle' | 'exitHead' | 'exitHeadDiameter' | 'exitHeadDepth'> = {};
    for (const k of ['head', 'headDiameter', 'headDepth', 'headAngle', 'exitHead', 'exitHeadDiameter', 'exitHeadDepth'] as const) {
      if (r[k] !== undefined) (heads as Record<string, unknown>)[k] = r[k];
    }
    // Schema 62 (pointed bottoms spec §3): `point` is `true` or absent; any other value drops the ROW. A point on a row
    // that cannot use it (through, tilted, cam-paired) is well-formed and KEPT: it waits (spec §6).
    // Schema 63 (brad-point spec §2): `'brad'` too; anything else still drops the row.
    if (r.point !== undefined && r.point !== true && r.point !== 'brad') continue;
    const point: Pick<HoleRow, 'point'> = r.point === true ? { point: true } : r.point === 'brad' ? { point: 'brad' } : {};
    // Schema 71 (bit angle spec §2, fu 1082): `pointAngle` is 135 or 90 or absent (any other value drops the ROW); beside a
    // `point` that is not `true` it is a STRAY key, dropped, the row kept. Kept on a pointed row whose point waits.
    if (r.pointAngle !== undefined && !validPointAngle(r.pointAngle)) continue;
    const pointAngle: Pick<HoleRow, 'pointAngle'> = point.point === true && validPointAngle(r.pointAngle) ? { pointAngle: r.pointAngle } : {};
    // Schema 64 (plugs spec §2): `plug` is `true` or absent; any other value drops the ROW. A plug on anything but a
    // counterbore is a STRAY key, dropped (the row kept): the store never writes one (`PLUG_NOT_COUNTERBORE`).
    if (r.plug !== undefined && r.plug !== true) continue;
    const plug: Pick<HoleRow, 'plug'> = r.plug === true && r.head === 'counterbore' ? { plug: true } : {};
    // Schema 67 (plug wood spec §2, fu 1084): a non-string `plugMaterial` drops the ROW; one on a row that keeps no plug is a
    // STRAY key, dropped; an unknown or non-solid id drops the KEY, the row kept (a loose tenon `material`'s rule, fu 900, 1067).
    if (r.plugMaterial !== undefined && typeof r.plugMaterial !== 'string') continue;
    // Schema 68 (exit plug spec §3, fu 1087): `exitPlug` is `true` or absent (any other value drops the ROW); on a row that keeps
    // no exit counterbore it is a STRAY key, dropped. The wood is kept beside either plug.
    if (r.exitPlug !== undefined && r.exitPlug !== true) continue;
    const exitPlug: Pick<HoleRow, 'exitPlug'> = r.exitPlug === true && r.exitHead === 'counterbore' ? { exitPlug: true } : {};
    // Schema 69 (open holes spec §3, fu 331): `open` is `true` or absent (any other value drops the ROW); on a row that is not
    // `openPlain` (a tilt, a head, a point) it is a STRAY key, dropped, the row kept.
    if (r.open !== undefined && r.open !== true) continue;
    const plugWood: Pick<HoleRow, 'plugMaterial'> = (plug.plug === true || exitPlug.exitPlug === true) && typeof r.plugMaterial === 'string' && known.has(r.plugMaterial)
      && materialKind(r.plugMaterial) === 'solid' ? { plugMaterial: r.plugMaterial } : {};
    const row: Omit<HoleRow, 'id'> = {
      face, from: r.from as CutFrom, diameter: r.diameter, depth: r.depth as number | 'through',
      along, alongFrom: r.alongFrom as CutFrom, station: r.station as number, count: r.count as number,
      pitch: r.pitch as number, acrossFrom: r.acrossFrom as CutFrom, inset: r.inset as number, ...tilts, ...heads, ...point,
    };
    if (headProblem(row) !== null) continue;
    const open: Pick<HoleRow, 'open'> = r.open === true && openPlain(row) ? { open: true } : {};
    // Schema 70 (tapered sockets spec §9, fu 449): a present `taper` must be `validTaper`, else the ROW is dropped (the size
    // rule); on a row that is not `taperPlain` (a head, a point, an open edge) it is a STRAY key, dropped, the row kept.
    if (r.taper !== undefined && !validTaper(r.taper)) continue;
    const taper: Pick<HoleRow, 'taper'> = r.taper !== undefined && taperPlain({ ...row, ...open }) ? { taper: r.taper as number } : {};
    // Schema 74 (round pins spec R9): the socket pin group, all four or none, else the ROW is dropped.
    const pinKeys = [r.pinDiameter, r.pinAt, r.pinAcross, r.pinFrom].filter((v) => v !== undefined).length;
    if (pinKeys !== 0 && (pinKeys !== 4 || !positive(r.pinDiameter) || !positive(r.pinAt)
      || !VALID_DIMENSIONS.includes(r.pinAcross as Dimension) || r.pinAcross === face || !side(r.pinFrom))) continue;
    // Schema 76 (staked pins spec K2): the stop, only beside the group, finite and > 0, else the ROW is dropped.
    if (r.pinDepth !== undefined && (pinKeys !== 4 || !positive(r.pinDepth))) continue;
    const pin: Pick<HoleRow, 'pinDiameter' | 'pinAt' | 'pinAcross' | 'pinFrom' | 'pinDepth'> = pinKeys === 4
      ? { pinDiameter: r.pinDiameter as number, pinAt: r.pinAt as number, pinAcross: r.pinAcross as Dimension, pinFrom: r.pinFrom as CutFrom,
        ...(r.pinDepth !== undefined ? { pinDepth: r.pinDepth as number } : {}) } : {};
    // Schema 75 (round pegs spec D2): the peg's wood, only beside the pin group, a known SOLID id; otherwise the key alone is dropped.
    const pegWood: Pick<HoleRow, 'pegMaterial'> = pinKeys === 4 && typeof r.pegMaterial === 'string' && known.has(r.pegMaterial)
      && materialKind(r.pegMaterial) === 'solid' ? { pegMaterial: r.pegMaterial } : {};
    out.push({
      id: takeId(r.id, seen), face, from: r.from as CutFrom, diameter: r.diameter, depth: r.depth as number | 'through',
      along, alongFrom: r.alongFrom as CutFrom, station: r.station as number, count: r.count as number,
      pitch: r.pitch as number, acrossFrom: r.acrossFrom as CutFrom, inset: r.inset as number, ...tilts, ...heads, ...point, ...pointAngle, ...plug, ...plugWood, ...exitPlug, ...open, ...taper, ...pin, ...pegWood,
    });
  }
  return out;
}

/** The loaders' two field predicates (fu 729: one pair, not a local copy per validator). */
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const side = (v: unknown): v is CutFrom => v === 'min' || v === 'max';
/** A drawbore pin's offset (schema 57, D11) or a pair's stagger (schema 59, fu 1064): finite and non-zero (a zero is stored as no key). */
const pinOffsetOk = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v !== 0;

/**
 * A part's round tenons (round tenons spec §3.1, §3.2), or undefined (no key: a tenon-free part keeps its bytes). Dropped,
 * never clamped: not an object, an `end` other than min | max, a non-finite or non-positive diameter or length, and a
 * second tenon for an end (the first wins). A FAULTED but well-formed tenon (`too-wide`...) is KEPT. Ids are scoped to
 * this board (invariant 33), like a hole row's, and shared with the rectangular tenons' (`validateBoard`'s `tenonIds`). Rebuilt field by field, in canonical order (`withTenons`).
 */
function validateTenons(raw: unknown, seen: Set<string>, known: ReadonlySet<string> = BUILT_IN_MATERIAL_IDS): RoundTenon[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ends = new Set<string>();
  const out: RoundTenon[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const t = item as Record<string, unknown>;
    if (t.end !== 'min' && t.end !== 'max') continue;
    if (!positive(t.diameter) || !positive(t.length) || ends.has(t.end)) continue;
    // A present `depth` (fu 479, v51) must be finite and > 0, else the tenon is dropped (as a dovetail's bad `lap`).
    if (t.depth !== undefined && !positive(t.depth)) continue;
    // A present `taper` (fu 449, v70) must be `validTaper`, else the tenon is dropped.
    if (t.taper !== undefined && !validTaper(t.taper)) continue;
    // The wedge group (fu 1099 (b), v72): all four or none, `wedges` 1, depth and kerf > 0, `wedgeSpread` width | thickness, else
    // the TENON is dropped (the rect tenon's rule); the wood and fat end only beside it, as a rect tenon's (fu 1053): a non-string
    // wood or a fat end not > 0 drops the tenon, an unknown wood drops the key.
    const wedgeKeys = [t.wedges, t.wedgeDepth, t.wedgeKerf, t.wedgeSpread].filter((v) => v !== undefined).length;
    if (wedgeKeys !== 0 && (wedgeKeys !== 4 || t.wedges !== 1 || !positive(t.wedgeDepth) || !positive(t.wedgeKerf)
      || (t.wedgeSpread !== 'width' && t.wedgeSpread !== 'thickness'))) continue;
    // `wedgeAngle` (fu 1099 (h), v73): only beside the group, finite, |a| <= 90, else the TENON is dropped; then FOLDED (any
    // angle is one kerf, stored once: `foldKerf`), so a 60 loads as thickness -30 and a 0 loads with no key.
    if (t.wedgeAngle !== undefined && (wedgeKeys !== 4 || typeof t.wedgeAngle !== 'number' || !Number.isFinite(t.wedgeAngle) || Math.abs(t.wedgeAngle) > 90)) continue;
    const folded = wedgeKeys === 4 ? foldKerf(t.wedgeSpread as 'width' | 'thickness', (t.wedgeAngle as number | undefined) ?? 0) : undefined;
    if ((t.wedgeMaterial !== undefined || t.wedgeFat !== undefined) && wedgeKeys !== 4) continue;
    if (t.wedgeMaterial !== undefined && typeof t.wedgeMaterial !== 'string') continue;
    if (t.wedgeFat !== undefined && !positive(t.wedgeFat)) continue;
    // Schema 74 (round pins spec R9): the pin group, all three or none, else the TENON is dropped.
    const pinKeys = [t.pinDiameter, t.pinAt, t.pinAcross].filter((v) => v !== undefined).length;
    if (pinKeys !== 0 && (pinKeys !== 3 || !positive(t.pinDiameter) || !positive(t.pinAt) || (t.pinAcross !== 'width' && t.pinAcross !== 'thickness'))) continue;
    // Schema 76 (staked pins spec K3): an oblique pin's angles, only beside the group, finite, the turn in (−45, 45] and |tilt| < 45
    // (the one stored form, `foldPin`), else the TENON is dropped; a 0 loads with no key.
    const angle = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
    if (t.pinTurn !== undefined && (pinKeys !== 3 || !angle(t.pinTurn) || !((t.pinTurn as number) > -45 && (t.pinTurn as number) <= 45))) continue;
    if (t.pinTilt !== undefined && (pinKeys !== 3 || !angle(t.pinTilt) || !(Math.abs(t.pinTilt as number) < 45))) continue;
    // A sloped shoulder (fu 478, v87): each present slope finite and within ±1.5, else the TENON is dropped; a 0 loads with no key.
    const slope = (v: unknown) => v === undefined || (angle(v) && Math.abs(v as number) <= MAX_SHOULDER_SLOPE);
    if (!slope(t.slopeWidth) || !slope(t.slopeThickness)) continue;
    ends.add(t.end);
    out.push({
      id: takeId(t.id, seen), end: t.end, diameter: t.diameter, length: t.length, ...(t.depth !== undefined ? { depth: t.depth as number } : {}), ...(t.taper !== undefined ? { taper: t.taper as number } : {}),
      ...(wedgeKeys === 4 ? { wedges: 1 as const, wedgeDepth: t.wedgeDepth as number, wedgeKerf: t.wedgeKerf as number, ...folded } : {}),
      ...(typeof t.wedgeMaterial === 'string' && known.has(t.wedgeMaterial) ? { wedgeMaterial: t.wedgeMaterial } : {}),
      ...(t.wedgeFat !== undefined ? { wedgeFat: t.wedgeFat as number } : {}),
      ...(pinKeys === 3 ? { pinDiameter: t.pinDiameter as number, pinAt: t.pinAt as number, pinAcross: t.pinAcross as 'width' | 'thickness',
        ...(t.pinTurn !== undefined && t.pinTurn !== 0 ? { pinTurn: t.pinTurn as number } : {}),
        ...(t.pinTilt !== undefined && t.pinTilt !== 0 ? { pinTilt: t.pinTilt as number } : {}) } : {}),
      ...(t.slopeWidth ? { slopeWidth: t.slopeWidth as number } : {}), ...(t.slopeThickness ? { slopeThickness: t.slopeThickness as number } : {}),
    });
  }
  return out.length ? withTenons({} as Pick<Board, 'tenons'>, out).tenons : undefined;
}

/**
 * A part's dovetails (dovetails spec §3.4, §8), or undefined (no key: a dovetail-free part keeps its bytes). Dropped, never
 * clamped: not an object, `dim` not length | width, `end` not min | max, `role` not tails | pins, `count` not an integer
 * from 1 to DOVETAIL_COUNT_MAX (100: would freeze the view, as HOLE_COUNT_MAX), a non-finite or non-positive `slope`, `pin` or `depth`, a pins entry without `outside` min | max, a present `lap` that is not finite and > 0 (v27), a present `lip` that is not finite and > 0 or sits on an entry with no `lap` (v34), a present `lipEdges` that is not min | max | both or sits on a tails entry or an entry with no (valid) `lip` (v34, chunk 2), a present `plainMin` or `plainMax` that is not finite and > 1e-9 (v35), and a second one
 * for a `(dim, end)` (the first, in RAW order, wins). A tails entry's `outside` is dropped, the entry kept. A FAULTED but
 * well-formed dovetail (a slope of 1:20) is KEPT. Ids are scoped to this board (invariant 33), like a tenon's. Rebuilt
 * field by field, in canonical order (`withDovetails`).
 */
function validateDovetails(raw: unknown): Dovetail[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const ends = new Set<string>();
  const out: Dovetail[] = [];
  const margin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 1e-9;
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const d = item as Record<string, unknown>;
    if ((d.dim !== 'length' && d.dim !== 'width') || !side(d.end) || (d.role !== 'tails' && d.role !== 'pins')) continue;
    if (typeof d.count !== 'number' || !Number.isInteger(d.count) || d.count < 1 || d.count > DOVETAIL_COUNT_MAX) continue;
    if (!positive(d.slope) || !positive(d.pin) || !positive(d.depth)) continue;
    if (d.role === 'pins' && !side(d.outside)) continue;
    if (d.lap !== undefined && !positive(d.lap)) continue;
    if (d.lip !== undefined && (!positive(d.lip) || d.lap === undefined)) continue;
    if (d.lipEdges !== undefined && ((d.lipEdges !== 'min' && d.lipEdges !== 'max' && d.lipEdges !== 'both') || d.role !== 'pins' || d.lip === undefined)) continue;
    if (d.plainMin !== undefined && !margin(d.plainMin)) continue;
    if (d.plainMax !== undefined && !margin(d.plainMax)) continue;
    const key = `${d.dim}|${d.end}`;
    if (ends.has(key)) continue;
    ends.add(key);
    out.push({
      id: takeId(d.id, seen), dim: d.dim, end: d.end, role: d.role, count: d.count, slope: d.slope, pin: d.pin, depth: d.depth,
      ...(d.role === 'pins' ? { outside: d.outside as 'min' | 'max' } : {}),
      ...(d.lap !== undefined ? { lap: d.lap as number } : {}),
      ...(d.lip !== undefined ? { lip: d.lip as number } : {}),
      ...(d.lipEdges !== undefined ? { lipEdges: d.lipEdges as 'min' | 'max' | 'both' } : {}),
      ...(d.plainMin !== undefined ? { plainMin: d.plainMin as number } : {}),
      ...(d.plainMax !== undefined ? { plainMax: d.plainMax as number } : {}),
    });
  }
  return out.length ? withDovetails({} as Pick<Board, 'dovetails'>, out).dovetails : undefined;
}

/**
 * A part's rectangular tenons (apron tenons spec §3.1, schema 37), or undefined (no key: a part with none keeps its bytes).
 * Dropped, never clamped: not an object, an `end` other than min | max, a `widthFrom` or `thicknessFrom` other than min | max, a
 * non-finite or non-positive `length`, `width` or `thickness`, a non-finite or negative inset, and a second tenon for an end (the
 * first wins), a wedge group that is partial or malformed (`wedges` not 1, 2 or 3; `wedgeDepth` or `wedgeKerf` not positive), and a
 * haunch group that is partial or malformed (`haunchFrom` not min | max, `haunchInset` not finite and >= 0 (0 is real), `haunchLength` not positive),
 * and a drawbore pin group that is partial or malformed (`pinDiameter` or `pinAt` not positive, a `pinOffset` without the group,
 * not finite or zero; schema 57, fu 711; a `pinSpacing` without the group, not finite or not > 0, schema 58, fu 1063; a `pinStagger`
 * without a `pinSpacing`, not finite or zero, schema 59, fu 1064).
 * A FAULTED but well-formed tenon (too long, too wide, a kerf deeper than the tenon) is KEPT. Ids are scoped to this board (invariant 33).
 * Rebuilt field by field, in canonical order (`withRectTenons`).
 */
function validateRectTenons(raw: unknown, seen: Set<string>, known: ReadonlySet<string> = BUILT_IN_MATERIAL_IDS): RectTenon[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ends = new Set<string>();
  const out: RectTenon[] = [];
  const inset = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const t = item as Record<string, unknown>;
    if (!side(t.end) || !side(t.widthFrom) || !side(t.thicknessFrom)) continue;
    if (!positive(t.length) || !positive(t.width) || !positive(t.thickness) || !inset(t.widthInset) || !inset(t.thicknessInset)) continue;
    // Wedge kerfs (schema 38): all three or none; a partial or malformed group drops the entry.
    const wedgeKeys = [t.wedges, t.wedgeDepth, t.wedgeKerf].filter((v) => v !== undefined).length;
    if (wedgeKeys !== 0 && (wedgeKeys !== 3 || !(t.wedges === 1 || t.wedges === 2 || t.wedges === 3) || !positive(t.wedgeDepth) || !positive(t.wedgeKerf))) continue;
    // The wedge wood and fat end (schema 56, fu 1053 W2): only on a wedged tenon; a non-string wood or a fat end not finite and
    // > 0 drops the entry; an unknown wood id drops the KEY, the tenon kept (fu 900's rule).
    if ((t.wedgeMaterial !== undefined || t.wedgeFat !== undefined) && wedgeKeys !== 3) continue;
    if (t.wedgeMaterial !== undefined && typeof t.wedgeMaterial !== 'string') continue;
    if (t.wedgeFat !== undefined && !positive(t.wedgeFat)) continue;
    // Haunch (schema 38): all three or none; `haunchInset` 0 is a REAL value (to the edge), never dropped.
    const haunchKeys = [t.haunchFrom, t.haunchInset, t.haunchLength].filter((v) => v !== undefined).length;
    if (haunchKeys !== 0 && (haunchKeys !== 3 || !side(t.haunchFrom) || !inset(t.haunchInset) || !positive(t.haunchLength))) continue;
    // Round ends (schema 49, fu 926): exactly 'round', and never with a haunch (a round mortise is never stepped).
    if (t.ends !== undefined && (t.ends !== 'round' || haunchKeys !== 0)) continue;
    // Drawbore pin (schema 57, fu 711): both keys or none, each positive; a partial or malformed group drops the entry.
    const pinKeys = [t.pinDiameter, t.pinAt].filter((v) => v !== undefined).length;
    if (pinKeys !== 0 && (pinKeys !== 2 || !positive(t.pinDiameter) || !positive(t.pinAt))) continue;
    // Its offset across the width (D11): only beside the group, finite and non-zero (0 is never written); else the entry drops.
    if (t.pinOffset !== undefined && (pinKeys !== 2 || !pinOffsetOk(t.pinOffset))) continue;
    // A pair's spacing (two pins spec T1, T2, fu 1063; schema 58): only beside the group, finite and > 0; else the entry drops (the
    // group's rule: dropping only the key would quietly turn a pair into one pin, the very loss the bump exists for).
    if (t.pinSpacing !== undefined && (pinKeys !== 2 || !positive(t.pinSpacing))) continue;
    // A pair's stagger (pin stagger spec G1, G2, fu 1064; schema 59): only beside a spacing, finite and non-zero (0 is never
    // written); else the entry drops (dropping only the key would quietly put a staggered pair in line).
    if (t.pinStagger !== undefined && (t.pinSpacing === undefined || !pinOffsetOk(t.pinStagger))) continue;
    // A sliding dovetail's tail (spec S1; schema 90, fu 500): a slope in (0, 1], else the entry drops.
    if (t.flare !== undefined && !undercutOk(t.flare)) continue;
    if (ends.has(t.end)) continue;
    ends.add(t.end);
    out.push({
      id: takeId(t.id, seen), end: t.end, length: t.length, width: t.width, widthFrom: t.widthFrom, widthInset: t.widthInset,
      thickness: t.thickness, thicknessFrom: t.thicknessFrom, thicknessInset: t.thicknessInset,
      ...(wedgeKeys === 3 ? { wedges: t.wedges as 1 | 2 | 3, wedgeDepth: t.wedgeDepth as number, wedgeKerf: t.wedgeKerf as number } : {}),
      ...(typeof t.wedgeMaterial === 'string' && known.has(t.wedgeMaterial) ? { wedgeMaterial: t.wedgeMaterial } : {}),
      ...(t.wedgeFat !== undefined ? { wedgeFat: t.wedgeFat as number } : {}),
      ...(haunchKeys === 3 ? { haunchFrom: t.haunchFrom as CutFrom, haunchInset: t.haunchInset as number, haunchLength: t.haunchLength as number } : {}),
      ...(t.ends === 'round' ? { ends: 'round' as const } : {}),
      ...(pinKeys === 2 ? { pinDiameter: t.pinDiameter as number, pinAt: t.pinAt as number } : {}),
      ...(t.pinOffset !== undefined ? { pinOffset: t.pinOffset as number } : {}),
      ...(t.pinSpacing !== undefined ? { pinSpacing: t.pinSpacing as number } : {}),
      ...(t.pinStagger !== undefined ? { pinStagger: t.pinStagger as number } : {}),
      ...(t.flare !== undefined ? { flare: t.flare as number } : {}),
    });
  }
  return out.length ? withRectTenons({} as Pick<Board, 'rectTenons'>, out).rectTenons : undefined;
}

/**
 * A part's mortises (apron tenons spec §3.3, schema 37), or undefined (no key). Dropped, never clamped: not an object, a `face`
 * or `along` that is not a dimension or the two equal, a flag that is not min | max, a non-finite or negative `station` or
 * `inset`, a non-finite or non-positive `long`, `short` or `depth`, a `through` that is not `true` or that comes with a `depth` (a blind one needs a positive `depth`), and a `tiltAlong`, `tiltAcross` or `twist` that is present
 * and not a finite non-zero number (a stored zero is never written), and a partial or malformed step group (`haunchSide` not min | max,
 * `haunchLong` or `haunchDepth` not positive), and a partial or malformed drawbore pin group (`pinDiameter` or `pinAt` not positive,
 * `pinFrom` not min | max, a `pinOffset` without the group, not finite or zero; schema 57, fu 711; a `pinDepth` without the group, not a
 * number or not positive, fu 1058; a `pinSpacing` without the group, not finite or not > 0, schema 58, fu 1063; a `pinStagger` without a
 * `pinSpacing`, not finite or zero, schema 59, fu 1064; a `pegMaterial` that is not a string or has no group, schema 60, fu 1067: an
 * unknown or sheet id drops the KEY only). A FAULTED but well-formed mortise (a tilt past 45 degrees,
 * a section too big for the face) is KEPT. Ids are scoped to this board (invariant 33). Stored order.
 */
function validateMortises(raw: unknown, known: ReadonlySet<string> = BUILT_IN_MATERIAL_IDS): Mortise[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: Mortise[] = [];
  const nonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const slope = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v !== 0;
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const m = item as Record<string, unknown>;
    const face = m.face as Dimension;
    const along = m.along as Dimension;
    if (!VALID_DIMENSIONS.includes(face) || !VALID_DIMENSIONS.includes(along) || face === along) continue;
    if (!side(m.from) || !side(m.alongFrom) || !side(m.acrossFrom)) continue;
    if (!nonNeg(m.station) || !nonNeg(m.inset) || !positive(m.long) || !positive(m.short)) continue;
    // Through (schema 38): `true` with NO depth, or absent with a positive one; anything else drops the entry.
    if (m.through !== undefined ? m.through !== true || m.depth !== undefined : !positive(m.depth)) continue;
    // Step (schema 38): all three or none.
    const stepKeys = [m.haunchSide, m.haunchLong, m.haunchDepth].filter((v) => v !== undefined).length;
    if (stepKeys !== 0 && (stepKeys !== 3 || !side(m.haunchSide) || !positive(m.haunchLong) || !positive(m.haunchDepth))) continue;
    // Schema 45: `domino` is one of `DOMINO_SIZES`, on a BLIND, step-free mortise; anything else drops the mortise (never a guessed size).
    if (m.domino !== undefined && (!(typeof m.domino === 'string' && DOMINO_SIZES.includes(m.domino as DominoSize)) || m.through !== undefined || stepKeys !== 0)) continue;
    if ((m.tiltAlong !== undefined && !slope(m.tiltAlong)) || (m.tiltAcross !== undefined && !slope(m.tiltAcross)) || (m.twist !== undefined && !slope(m.twist))) continue;
    // Schema 48 (fu 898): `ends` is `'round'` on a step-free, untilted, untwisted mortise; anything else drops the mortise. On a Domino
    // the KEY is dropped (C9: a Domino is round by its size, so its stored form stays one string before and after this round).
    const tilted = [m.tiltAlong, m.tiltAcross, m.twist].some((v) => v !== undefined && v !== 0);
    if (m.ends !== undefined && (m.ends !== 'round' || stepKeys !== 0 || tilted)) continue;
    // Flared (schema 92, fu 750): positive, on a step-free, square-ended mortise that is no Domino's; anything else drops the mortise.
    if (m.flare !== undefined && (!positive(m.flare) || stepKeys !== 0 || m.ends !== undefined || m.domino !== undefined)) continue;
    // Drawbore pin (schema 57, fu 711): all three or none; a partial or malformed group drops the entry.
    const pinKeys = [m.pinDiameter, m.pinAt, m.pinFrom].filter((v) => v !== undefined).length;
    if (pinKeys !== 0 && (pinKeys !== 3 || !positive(m.pinDiameter) || !positive(m.pinAt) || !side(m.pinFrom))) continue;
    // Its offset along the long span (D11): only beside the group, finite and non-zero (0 is never written); else the entry drops.
    if (m.pinOffset !== undefined && (pinKeys !== 3 || !pinOffsetOk(m.pinOffset))) continue;
    // A STOPPED pin's depth (stopped pin spec S1, fu 1058; still schema 57): only beside the group, finite and positive; else the entry drops.
    if (m.pinDepth !== undefined && (pinKeys !== 3 || !positive(m.pinDepth))) continue;
    // A pair's spacing (two pins spec T1, T2, fu 1063; schema 58): only beside the group, finite and > 0; else the entry drops.
    if (m.pinSpacing !== undefined && (pinKeys !== 3 || !positive(m.pinSpacing))) continue;
    // A pair's stagger (pin stagger spec G1, G2, fu 1064; schema 59): only beside a spacing, finite and non-zero; else the entry drops.
    if (m.pinStagger !== undefined && (m.pinSpacing === undefined || !pinOffsetOk(m.pinStagger))) continue;
    // The pegs' wood (peg wood spec P2, fu 1067; schema 60): a string, only beside the pin group; else the entry drops. An unknown or sheet id drops the KEY below.
    if (m.pegMaterial !== undefined && (typeof m.pegMaterial !== 'string' || pinKeys !== 3)) continue;
    out.push({
      id: takeId(m.id, seen), face, from: m.from, along, alongFrom: m.alongFrom, station: m.station, acrossFrom: m.acrossFrom,
      inset: m.inset, long: m.long, short: m.short,
      ...(m.through === true ? { through: true as const } : { depth: m.depth as number }),
      ...(stepKeys === 3 ? { haunchSide: m.haunchSide as CutFrom, haunchLong: m.haunchLong as number, haunchDepth: m.haunchDepth as number } : {}),
      ...(m.tiltAlong !== undefined ? { tiltAlong: m.tiltAlong as number } : {}),
      ...(m.tiltAcross !== undefined ? { tiltAcross: m.tiltAcross as number } : {}),
      ...(m.twist !== undefined ? { twist: m.twist as number } : {}),
      ...(m.domino !== undefined ? { domino: m.domino as DominoSize } : {}),
      ...(m.ends === 'round' && m.domino === undefined ? { ends: 'round' as const } : {}),
      // Schema 47 (fu 900): a picked tenon material; an unknown id or a non-string drops the KEY, the mortise kept (a key kerf's rule).
      ...(typeof m.material === 'string' && known.has(m.material) ? { material: m.material } : {}),
      ...(m.flare !== undefined ? { flare: m.flare as number } : {}),
      ...(pinKeys === 3 ? { pinDiameter: m.pinDiameter as number, pinAt: m.pinAt as number, pinFrom: m.pinFrom as CutFrom } : {}),
      ...(m.pinOffset !== undefined ? { pinOffset: m.pinOffset as number } : {}),
      ...(m.pinDepth !== undefined ? { pinDepth: m.pinDepth as number } : {}),
      ...(m.pinSpacing !== undefined ? { pinSpacing: m.pinSpacing as number } : {}),
      ...(m.pinStagger !== undefined ? { pinStagger: m.pinStagger as number } : {}),
      ...(typeof m.pegMaterial === 'string' && known.has(m.pegMaterial) && materialKind(m.pegMaterial) === 'solid' ? { pegMaterial: m.pegMaterial } : {}),
    });
  }
  return out.length ? out : undefined;
}

/**
 * A part's miter slots (splined miters spec §3, schema 39; through and `material`, schema 40), or undefined (no key). Dropped, never clamped: not an object, an
 * `end`, `stationFrom` or `insetFrom` that is not min | max, a non-finite or negative `station` or `inset` (0 is KEPT: well-formed,
 * faulted later), a non-finite or non-positive `long`, `short` or `depth`. A FAULTED but well-formed slot is KEPT. Ids are scoped to
 * this board (invariant 33), in ONE scope with its face biscuit slots (`seen`, shared: the miter slots take their ids first).
 * Stored in canonical order.
 */
function validateMiterSlots(raw: unknown, known: ReadonlySet<string> = BUILT_IN_MATERIAL_IDS, seen: Set<string> = new Set<string>()): MiterSlot[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: MiterSlot[] = [];
  const nonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const s = item as Record<string, unknown>;
    if (!side(s.end) || !side(s.insetFrom)) continue;
    if (!nonNeg(s.inset) || !positive(s.short) || !positive(s.depth)) continue;
    // Schema 40: `through` is `true` or absent, and a through slot carries none of the stopped-only keys.
    if (s.through !== undefined && s.through !== true) continue;
    const stopped = s.through === undefined;
    // `biscuit` is one of `BISCUIT_SIZES` (five since schema 44), on a STOPPED slot; anything else drops the SLOT (never a guessed size).
    if (s.biscuit !== undefined && (!stopped || !(typeof s.biscuit === 'string' && BISCUIT_SIZES.includes(s.biscuit as BiscuitSize)))) continue;
    if (stopped ? !side(s.stationFrom) || !nonNeg(s.station) || !positive(s.long) : s.stationFrom !== undefined || s.station !== undefined || s.long !== undefined) continue;
    // An unknown material id drops the KEY (the slot is kept), as a part's unknown material falls back (validateSharedFields).
    // A biscuit slot carries no material (a biscuit is bought, not cut): the field drops, the slot stays.
    const material = s.biscuit === undefined && typeof s.material === 'string' && known.has(s.material) ? s.material : undefined;
    out.push({
      id: takeId(s.id, seen), end: s.end,
      ...(stopped ? { stationFrom: s.stationFrom as CutFrom, station: s.station as number, long: s.long as number } : { through: true as const }),
      insetFrom: s.insetFrom, inset: s.inset, short: s.short, depth: s.depth,
      ...(s.biscuit !== undefined ? { biscuit: s.biscuit as BiscuitSize } : {}),
      ...(material !== undefined ? { material } : {}),
    });
  }
  return out.length ? withMiterSlots({} as Pick<Board, 'miterSlots'>, out).miterSlots : undefined;
}

/**
 * A part's FACE biscuit slots (butt biscuits spec §3, §3.1, schema 43), or undefined (no key). Dropped, never clamped: not an
 * object; a `face` or `along` that is not a dimension, or `along === face`; a `from`, `alongFrom` or `acrossFrom` that is not
 * min | max; a non-finite or negative `station` or `inset` (0 is KEPT); a non-finite or non-positive `long`, `short` or `depth`;
 * a `biscuit` missing or not one of `BISCUIT_SIZES`; an extra `through` or `material` (a face slot has neither). A well-formed
 * slot whose numbers do not take its biscuit is KEPT (faulted later, `size`). Ids share ONE scope with the part's miter slots
 * (`seen`, invariant 33): the first keeps its id, a later one is re-minted. Stored in canonical order (size-independent).
 */
function validateBiscuitSlots(raw: unknown, seen: Set<string>): BiscuitSlot[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: BiscuitSlot[] = [];
  const nonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const s = item as Record<string, unknown>;
    const face = s.face as Dimension;
    const along = s.along as Dimension;
    if (!VALID_DIMENSIONS.includes(face) || !VALID_DIMENSIONS.includes(along) || face === along) continue;
    if (!side(s.from) || !side(s.alongFrom) || !side(s.acrossFrom)) continue;
    if (!nonNeg(s.station) || !nonNeg(s.inset) || !positive(s.long) || !positive(s.short) || !positive(s.depth)) continue;
    if (!(typeof s.biscuit === 'string' && BISCUIT_SIZES.includes(s.biscuit as BiscuitSize))) continue;
    if (s.through !== undefined || s.material !== undefined) continue;
    out.push({
      id: takeId(s.id, seen), face, from: s.from, along, alongFrom: s.alongFrom, station: s.station, long: s.long,
      acrossFrom: s.acrossFrom, inset: s.inset, short: s.short, depth: s.depth, biscuit: s.biscuit as BiscuitSize,
    });
  }
  return out.length ? withBiscuitSlots({} as Pick<Board, 'biscuitSlots'>, out).biscuitSlots : undefined;
}

/**
 * A part's key kerfs (keyed miters spec §3, schema 41), or undefined (no key). Dropped, never clamped: not an object, an `end`,
 * `line` or `from` outside its set, a non-finite `at` or one below 0 (0 is KEPT: well-formed, faulted later), a non-finite or
 * non-positive `kerf` or `depth`. An unknown `material` drops the field only. A FAULTED but well-formed kerf is KEPT. Ids are
 * scoped to this board (invariant 33), a scope of their own. Stored in canonical order.
 */
function validateMiterKeys(raw: unknown, known: ReadonlySet<string> = BUILT_IN_MATERIAL_IDS): MiterKey[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: MiterKey[] = [];
  const nonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const k = item as Record<string, unknown>;
    if (!side(k.end) || !side(k.from) || (k.line !== 'width' && k.line !== 'thickness')) continue;
    if (!nonNeg(k.at) || !positive(k.kerf) || !positive(k.depth)) continue;
    const material = typeof k.material === 'string' && known.has(k.material) ? k.material : undefined;
    out.push({ id: takeId(k.id, seen), end: k.end, line: k.line, from: k.from, at: k.at, kerf: k.kerf, depth: k.depth, ...(material !== undefined ? { material } : {}) });
  }
  return out.length ? withMiterKeys({} as Pick<Board, 'miterKeys'>, out).miterKeys : undefined;
}

/** A segment `type` this build cannot draw (spec §2.4): the whole document is refused, as a newer version is. */
function refuseUnknownSegment(type: string): never {
  throw new DocumentError(
    `This project has a curve this version of Sloyd can't read (segment type "${type}") — it was saved by a newer version of Sloyd.`,
  );
}

/**
 * Curve cuts (curves spec §2.3), in order. Dropped, never clamped: an unknown dimension or side; a start that is not two
 * finite numbers; no segments or more than CURVE_SEGMENTS_STORED_MAX; a segment with no string `type`, a `to` that is not
 * two finite numbers; an arc with an unknown `side`, both or neither of `rise`/`radius`, a non-positive one, a
 * zero-length chord, a rise over half its chord or a radius under half; an outline whose last `to` is not exactly `start`
 * (P1), that crosses itself or encloses no area as DRAWN (its arcs as `curveOutline`'s chords; fu 878 G-b). A touch is not a
 * crossing: a Bow's crown touches its edge by design. A STRING `type` other than line/arc REFUSES THE DOCUMENT (spec
 * §2.4). A faulted but well-formed curve (curveFaults) is KEPT. Ids scoped to this board, or this shape (invariant 33).
 */
function validateCurveCuts(raw: unknown, seen: Set<string> = new Set()): CurveCut[] {
  if (!Array.isArray(raw)) return [];
  const out: CurveCut[] = [];
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && finite(v[0]) && finite(v[1]);
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const c = item as Record<string, unknown>;
    const segsRaw = c.segments;
    // The refusal is decided before anything else about this curve: a newer build's curve must never be dropped quietly.
    if (Array.isArray(segsRaw)) {
      for (const s of segsRaw) {
        const t = (s as Record<string, unknown> | null)?.type;
        if (typeof t === 'string' && t !== 'line' && t !== 'arc' && t !== 'spline') refuseUnknownSegment(t);
      }
    }
    if (!VALID_DIMENSIONS.includes(c.through as Dimension)) continue;
    if (![c.uFrom, c.vFrom].every((f) => VALID_FROMS.includes(f as CutFrom))) continue;
    if (!pair(c.start)) continue;
    if (!Array.isArray(segsRaw) || segsRaw.length === 0 || segsRaw.length > CURVE_SEGMENTS_STORED_MAX) continue;
    const segments: CurveSegment[] = [];
    let at: [number, number] = [c.start[0], c.start[1]];
    let ok = true;
    for (const sr of segsRaw) {
      const s = sr as Record<string, unknown> | null;
      if (!s || !pair(s.to)) { ok = false; break; }
      const to: [number, number] = [s.to[0], s.to[1]];
      if (s.type === 'line') {
        segments.push({ type: 'line', to });
      } else if (s.type === 'spline') {
        // fu 364 (free curves spec F1): 1–SPLINE_THROUGH_MAX finite points (two alike in a row: `outlineDropped`, below).
        const through = s.through;
        if (!Array.isArray(through) || through.length === 0 || through.length > SPLINE_THROUGH_MAX || !through.every(pair)) { ok = false; break; }
        segments.push({ type: 'spline', to, through: (through as [number, number][]).map((p) => [p[0], p[1]] as [number, number]) });
      } else if (s.type === 'arc') {
        const chord = Math.hypot(to[0] - at[0], to[1] - at[1]);
        const hasRise = s.rise !== undefined;
        const hasRadius = s.radius !== undefined;
        if (s.side !== 'left' && s.side !== 'right') { ok = false; break; }
        if (hasRise === hasRadius || chord <= CURVE_EPS) { ok = false; break; }
        // A half circle stored a few ulps past its chord (a metric Half-round notch before 2026-10-22: its rise was
        // span / 2 against a chord of (start + span) − start) is held to the bound, never dropped; anything further
        // past it is malformed.
        // The rounding is half an ulp of the coordinates (a chord of (start + span) − start), so it scales with them.
        const slack = halfCircleSlack(at, to);
        const ulps = (x: number) => x <= slack;
        if (hasRise) {
          if (!finite(s.rise) || s.rise <= 0) { ok = false; break; }
          if (s.rise > chord / 2 && !ulps(s.rise - chord / 2)) { ok = false; break; }
          segments.push({ type: 'arc', to, side: s.side, rise: s.rise > chord / 2 ? chord / 2 : s.rise });
        } else {
          if (!finite(s.radius) || s.radius <= 0) { ok = false; break; }
          if (s.radius < chord / 2 && !ulps(chord / 2 - s.radius)) { ok = false; break; }
          segments.push({ type: 'arc', to, side: s.side, radius: s.radius < chord / 2 ? chord / 2 : s.radius });
        }
      } else { ok = false; break; }
      at = to;
    }
    if (!ok) continue;
    if (at[0] !== c.start[0] || at[1] !== c.start[1]) continue;           // P1: closes exactly
    // Crossing and area are judged on the outline the model BUILDS (`curveOutline`: every arc as the chords its bodies and
    // triangulation use; fu 878 G-b): judged on each arc's chord and crown alone, two arcs bowing into each other passed,
    // and the triangulator, handed a crossing outline, removed nearly the whole part. `outlineDropped` is THE predicate
    // (fu 364: `curveFaults` reports the same for a curve holding a spline, so no writer stores what this drops).
    if (outlineDropped({ through: c.through as Dimension, start: [c.start[0], c.start[1]], segments })) continue;
    const curve: CurveCut = { id: '', through: c.through as Dimension, uFrom: c.uFrom as CutFrom, vFrom: c.vFrom as CutFrom, start: [c.start[0], c.start[1]], segments };
    // fu 365 (recesses spec R2): a malformed recess, or one on any form but a handhold's or a cut-out's, drops the WHOLE curve — dropping the
    // field alone would cut it through. A recess as deep as the part is well-formed: kept, faulted (`too-deep`).
    if (c.recess !== undefined) {
      const r = c.recess as Record<string, unknown> | null;
      if (typeof r !== 'object' || r === null || !VALID_FROMS.includes(r.face as CutFrom) || !finite(r.depth) || r.depth <= 0) continue;
      // fu 1150 (c) (cut-outs spec C9): a cut-out's form takes a recess too (a pocket).
      if (!handholdFields(curve) && !cutoutFields(curve)) continue;
      // fu 1158 (a) (pocket floors spec F12): a floor radius kept when finite and positive; a malformed one drops the curve (a
      // flat floor is not what was drawn). One past its bound is well-formed: kept, faulted (`floor-too-big`).
      if (r.floor !== undefined && (!finite(r.floor) || r.floor <= 0)) continue;
      curve.recess = { face: r.face as CutFrom, depth: r.depth, ...(r.floor !== undefined ? { floor: r.floor as number } : {}) };
    }
    out.push({ ...curve, id: takeId(c.id, seen) });
  }
  return out;
}

/** A profile this build cannot build (spec P2): the whole document is refused, as a newer version is. */
function refuseProfile(why: string): never {
  throw new DocumentError(`This project has an edge profile this version of Sloyd can't build (${why}) — it was saved by a newer version of Sloyd.`);
}

/**
 * Edge profiles (profile runs spec §3.2), in order, ids from the part's curve `seen` set (spec P7). Dropped, never clamped:
 * a non-finite or non-positive size; a thumbnail depth outside (0, size); a negative or non-finite fillet; a bead whose
 * quirk is not > 0; an unknown face or facing; an end whose side is not length/width × min/max, or which is neither a
 * `through` end nor a `from` min/max with a finite `at` >= 0; a run that is not an object; two `through` ends of one value.
 * A symmetric kind's facing is normalised to 'face'. Stored in `canonicalRun` order (P11): an End to end run min → max, a
 * station run start before end along travel; a run with ends on two sides as stored (Q16: never re-ordered). REFUSED (the document, decided before any drop, spec §3.2/P2): an unknown
 * kind string; a run key other than loop/start/end/around (fu 1150 (b): `around` anything but a lone string is refused too;
 * one naming no curve of the part is DROPPED); a `loop` that is not exactly true, or a `loop` beside `start`/`end`
 * (`all round`; exactly `{ loop: true }` loads since b1, pushed as a fresh `{ loop: true }`, no canonical order); an end
 * whose side parses and which has a key other than side/through/from/at, or carries `through` together with `from`/`at`
 * (`stopped`, fu 391(1)), or a `through` that is not min/max. One-side station runs load since a2; ends on two sides since
 * b2 (spec §3.2 (B), no schema bump: a b1 build refuses them). A faulted but well-formed profile is KEPT (an inconsistent
 * two-side through end is `stop-off`, Q17).
 */
function validateProfiles(raw: unknown, seen: Set<string>, dims: Pick<Board, Dimension>, curveIds: ReadonlySet<string> = new Set()): ProfileCut[] {
  if (!Array.isArray(raw)) return [];
  const out: ProfileCut[] = [];
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const sideOf = (v: unknown): ProfileSide | null => {
    const s = v as Record<string, unknown> | null;
    return s && (s.across === 'length' || s.across === 'width') && VALID_FROMS.includes(s.from as CutFrom)
      ? { across: s.across, from: s.from as CutFrom } : null;
  };
  const endOf = (v: unknown): ProfileEnd | null => {
    const e = v as Record<string, unknown> | null;
    const side = sideOf(e?.side);
    if (!e || !side) return null;
    if (VALID_FROMS.includes(e.through as CutFrom)) return { side, through: e.through as CutFrom };
    if (!('through' in e) && VALID_FROMS.includes(e.from as CutFrom) && finite(e.at) && e.at >= 0) return { side, from: e.from as CutFrom, at: e.at };
    return null;
  };
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const p = item as Record<string, unknown>;
    // Refusals are decided before anything else: a newer build's profile must never be dropped quietly.
    if (typeof p.kind === 'string' && !PROFILE_KINDS.includes(p.kind as ProfileKind)) refuseProfile(`kind "${p.kind}"`);
    // Lamb's tongue spec T7 (schema 80): an unknown stop kind is a newer build's, refused, never dropped (content-keyed).
    if (typeof p.runout === 'string' && p.runout !== 'ramp' && p.runout !== 'tongue') refuseProfile(`stops "${p.runout}"`);
    // An ARRAY is no run any build writes: malformed, so the profile drops below (L8: it used to refuse the project, its
    // index read as an unknown key).
    const r = Array.isArray(p.run) ? null : p.run as Record<string, unknown> | null;
    if (typeof r === 'object' && r !== null) {
      for (const k of Object.keys(r)) if (k !== 'loop' && k !== 'start' && k !== 'end' && k !== 'around') refuseProfile(`run "${k}"`);
      // fu 1150 (b) (opening profiles spec O3): exactly `{ around: <string> }` is a run round an opening; `around` with any
      // other value, or beside another key, is a later build's form.
      if ('around' in r && (typeof r.around !== 'string' || Object.keys(r).length !== 1)) refuseProfile('round an opening');
      // b1: exactly `{ loop: true }` is All round; `loop` with any other value, or beside an end, is a later build's form.
      if ('loop' in r && (r.loop !== true || Object.keys(r).length !== 1)) refuseProfile('all round');
      for (const end of [r.start, r.end]) {
        const e = end as Record<string, unknown> | null;
        if (typeof e !== 'object' || e === null || !sideOf(e.side)) continue;   // an unreadable end is dropped below
        for (const k of Object.keys(e)) if (k !== 'side' && k !== 'through' && k !== 'from' && k !== 'at') refuseProfile(`run "${k}"`);
        if ('through' in e && ('from' in e || 'at' in e)) refuseProfile('stopped');
        if ('through' in e && !VALID_FROMS.includes(e.through as CutFrom)) refuseProfile('run "through"');
      }
    }
    if (!PROFILE_KINDS.includes(p.kind as ProfileKind)) continue;
    const kind = p.kind as ProfileKind;
    if (!VALID_FROMS.includes(p.face as CutFrom) || (p.facing !== 'face' && p.facing !== 'edge')) continue;
    if (!finite(p.size) || p.size <= 0) continue;
    // fu 892 (schema 56 spec C2): a chamfer's edge leg, when present, is finite and > 0; equal to `size` it loads WITHOUT the key.
    if (kind === 'thumbnail' ? !(finite(p.depth) && p.depth > 0 && p.depth < p.size)
      : kind === 'chamfer' ? p.depth !== undefined && !(finite(p.depth) && p.depth > 0) : p.depth !== undefined) continue;
    if (kind === 'thumbnail' || kind === 'chamfer' ? p.fillet !== undefined : !(finite(p.fillet) && p.fillet >= 0)) continue;
    if (kind === 'bead' && !((p.fillet as number) > 0)) continue;
    if (typeof r !== 'object' || r === null) continue;
    // fu 893 (ramp stops spec D7, schema 78), fu 1134 (a) (lamb's tongue spec T7, schema 80): `runout` is 'ramp' or 'tongue' on
    // a chamfer whose run has a station end; else malformed (an unknown STRING was refused above).
    if (p.runout !== undefined && ((p.runout !== 'ramp' && p.runout !== 'tongue') || kind !== 'chamfer' || 'loop' in r || 'around' in r)) continue;
    const ramp = p.runout === 'ramp' || p.runout === 'tongue' ? { runout: p.runout as 'ramp' | 'tongue' } : {};
    const leg = kind === 'chamfer' && p.depth !== undefined && p.depth !== p.size ? { depth: p.depth as number } : {};
    const fields = { kind, size: p.size, ...(kind === 'thumbnail' ? { depth: p.depth as number } : kind === 'chamfer' ? leg : { fillet: p.fillet as number }) };
    const sym = !profileAsymmetric(fields);
    const facing = sym ? 'face' : (p.facing as 'face' | 'edge');
    // fu 1150 (b) (O3): a run round an opening naming no curve on this part (after the curves' own id repair, inv 33: the
    // FIRST of a duplicate keeps its id, so the reference resolves to it) is malformed: DROPPED. One naming a curve that is
    // no through opening is well-formed and KEPT, faulted (`no-opening`).
    if ('around' in r) {
      if (!curveIds.has(r.around as string)) continue;
      out.push({ id: takeId(p.id, seen), face: p.face as CutFrom, ...fields, facing, run: { around: r.around as string } });
      continue;
    }
    // All round (b1): a loop has no ends to read or order, so it is pushed here, never through endOf (which would drop it).
    if ('loop' in r) {
      out.push({ id: takeId(p.id, seen), face: p.face as CutFrom, ...fields, facing, run: { loop: true } });
      continue;
    }
    const s = endOf(r.start);
    const e = endOf(r.end);
    if (!s || !e) continue;
    if ('through' in s && 'through' in e && s.through === e.through) continue;   // one end out through each end face
    if (p.runout !== undefined && 'through' in s && 'through' in e) continue;   // fu 893: a ramp needs a station end
    out.push({
      id: takeId(p.id, seen), face: p.face as CutFrom, ...fields, facing,
      run: canonicalRun(dims, p.face as CutFrom, { start: s, end: e }), ...ramp,
    });
  }
  return out;
}

/** A band type this build cannot use (spec §2.3): the whole document is refused, as a newer version is. */
function refuseBand(why: string): never {
  throw new DocumentError(`This project has an edge band this version of Sloyd can't use (${why}) — it was saved by a newer version of Sloyd.`);
}

/**
 * The per-entry FIELD rules every band-type validator shares (`validateBandTypes`, `validateBandLibrary`): the entry (key order as
 * stored: the documents' bytes depend on it), or null (dropped) for a non-string or empty name, a non-finite or negative thickness or allowance, a solid thickness of 0, a tape
 * width <= 0, or a price that is neither absent/null nor a finite number >= 0. `material` maps a solid's raw material to its stored
 * one, or null to drop the entry (the library); the document's maps an unknown or sheet one to pine. An unknown kind is dropped
 * here, never refused: the caller that refuses checks it first. `id()` is called only once the entry is kept (inv 33: a dropped entry never claims an id).
 */
function bandFields(t: Record<string, unknown>, material: (raw: unknown) => string | null, id: () => string): BandType | null {
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const nonNeg = (v: unknown): v is number => finite(v) && v >= 0;
  if (typeof t.name !== 'string' || t.name.trim() === '' || !nonNeg(t.thickness) || !nonNeg(t.lengthAllowance)) return null;
  const base = { name: cleanName(t.name.trim()), thickness: t.thickness, lengthAllowance: t.lengthAllowance };
  if (t.kind === 'tape') {
    if (!finite(t.tapeWidth) || t.tapeWidth <= 0) return null;
    // An ABSENT price reads as unpriced (final review 4); a present one must be null or >= 0, else the type is dropped.
    const price = t.pricePerFoot === undefined ? null : t.pricePerFoot;
    if (price !== null && !nonNeg(price)) return null;
    return { ...base, id: id(), kind: 'tape', tapeWidth: t.tapeWidth, pricePerFoot: price };
  }
  if (t.kind === 'solid') {
    if (t.thickness === 0 || !nonNeg(t.widthAllowance)) return null;
    const m = material(t.material);
    if (m === null) return null;
    return { ...base, id: id(), kind: 'solid', material: m, widthAllowance: t.widthAllowance };
  }
  return null;
}

/**
 * Band types (edge banding spec §2.1, §2.3), validated after materials (`known`) and before parts. Dropped, never clamped: a
 * non-string or empty name; a non-finite or negative thickness or allowance; a solid thickness of 0 (Amended (planning)
 * P2); a tape width <= 0; a price that is neither null nor a finite number >= 0. A solid type whose material is not a
 * known SOLID material reads pine (inv 49's fallback). REFUSED (the document): an unknown kind string. Ids per document
 * (inv 33, first wins; a `/` is kept, `takeRefId`, since uses reference the id); names deduped (`dedupeNames`). The built-in is re-added FIRST when absent.
 */
function validateBandTypes(raw: unknown, known: ReadonlySet<string>): BandType[] {
  const out: BandType[] = [];
  const seen = new Set<string>();
  const solid = (m: unknown) => (typeof m === 'string' && known.has(m) && !isSheetGood(m) ? m : DEFAULT_MATERIAL);
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'object' || item === null) continue;
    const t = item as Record<string, unknown>;
    if (typeof t.kind === 'string' && !(BAND_KINDS as readonly string[]).includes(t.kind)) refuseBand(`kind "${t.kind}"`);
    const f = bandFields(t, solid, () => takeRefId(t.id, seen));
    if (f) out.push(f);
  }
  const named = dedupeNames(out);
  return named.some((t) => t.id === BUILT_IN_BAND_ID) ? named : [{ ...BUILT_IN_BAND }, ...named];
}

/**
 * The browser's band LIBRARY (fu 399), validated on read: `bandFields`' rules, with three differences (there is no document to refuse
 * or to fall back in): the built-in (`band-iron-on`) is kept only as a TAPE (the remembered built-in, fu 1039; a solid one is dropped), a solid's `material` must be a built-in SOLID or a custom SOLID id
 * (`m-s-…`, inv 49) else the entry is DROPPED (never pine), and an unknown kind drops the entry. Ids through `takeRefId`, names deduped.
 */
export function validateBandLibrary(raw: unknown): BandType[] {
  const out: BandType[] = [];
  const seen = new Set<string>();
  const solid = (m: unknown) => (typeof m === 'string' && (BUILT_IN_MATERIAL_IDS.has(m) || isCustomMaterialId(m)) && !isSheetGood(m) ? m : null);
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'object' || item === null) continue;
    const t = item as Record<string, unknown>;
    if (t.id === BUILT_IN_BAND_ID && t.kind !== 'tape') continue; // fu 1039: the remembered built-in is a tape
    const f = bandFields(t, solid, () => takeRefId(t.id, seen));
    if (f) out.push(f);
  }
  return dedupeNames(out);
}

/**
 * The per-entry FIELD rules every hardware-type validator shares (`validateHardwareTypes`, `validateHardwareLibrary`): null (the
 * entry is dropped) for a non-string or empty name, a pack size that is not an integer in [1, PACK_SIZE_MAX], or a price that is
 * neither absent/null nor a finite number >= 0. The weight (POUNDS per piece, finite and > 0) drops the FIELD, never the type.
 * The id is NOT taken here: ids are taken after the marker checks, in entry order, by the caller.
 */
function hardwareFields(t: Record<string, unknown>): { name: string; packSize: number; price: number | null; weight: number | undefined } | null {
  if (typeof t.name !== 'string' || t.name.trim() === '') return null;
  if (typeof t.packSize !== 'number' || !Number.isInteger(t.packSize) || t.packSize < 1 || t.packSize > PACK_SIZE_MAX) return null;
  const price = t.pricePerPack === undefined ? null : t.pricePerPack;
  if (price !== null && !(typeof price === 'number' && Number.isFinite(price) && price >= 0)) return null;
  const weight = typeof t.weight === 'number' && Number.isFinite(t.weight) && t.weight > 0 ? t.weight : undefined;
  return { name: cleanName(t.name.trim()), packSize: t.packSize, price, weight };
}

/** fu 1093: a valid bolt declaration (size `5/16` or `M8`, a finite length > 0), rebuilt from its two keys; else undefined (the FIELD
 *  is dropped, the type kept, as the weight's rule). */
function boltDeclaration(v: unknown): BoltDeclaration | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const o = v as Record<string, unknown>;
  if (o.size !== '5/16' && o.size !== 'M8') return undefined;
  if (typeof o.length !== 'number' || !Number.isFinite(o.length) || o.length <= 0) return undefined;
  return { size: o.size, length: o.length };
}

/**
 * The browser's hardware LIBRARY (fu 405), validated on read: the same field rules as a document's types, but it holds NO marked
 * types (§2.1): an entry carrying a `biscuit`, `domino`, `dowel` or `cam` key is dropped. A valid bolt declaration is kept (fu 1093). Ids through
 * `takeRefId`, names deduped.
 */
export function validateHardwareLibrary(raw: unknown): HardwareType[] {
  const out: HardwareType[] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'object' || item === null) continue;
    const t = item as Record<string, unknown>;
    if (t.biscuit !== undefined || t.domino !== undefined || t.dowel !== undefined || t.cam !== undefined) continue;
    const f = hardwareFields(t);
    if (!f) continue;
    const bolt = boltDeclaration(t.bolt);
    out.push({ id: takeRefId(t.id, seen), name: f.name, packSize: f.packSize, pricePerPack: f.price, ...(bolt ? { bolt } : {}), ...(f.weight !== undefined ? { weight: f.weight } : {}) });
  }
  return dedupeNames(out);
}

/**
 * The browser's remembered JOINT-hardware prices (fu 1032), validated on read: the same field rules as a document's types, but each
 * entry carries EXACTLY ONE valid marker (a biscuit size, a Domino size, a dowel diameter > 0, or `cam: true`). An unmarked entry,
 * one with two or more markers, or one `hardwareFields` rejects is dropped; the first per marker (`rememberedFor`) is kept. Ids through `takeRefId`.
 */
export function validateJointHardware(raw: unknown): HardwareType[] {
  const out: HardwareType[] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'object' || item === null) continue;
    const t = item as Record<string, unknown>;
    const biscuit = typeof t.biscuit === 'string' && BISCUIT_SIZES.includes(t.biscuit as BiscuitSize) ? (t.biscuit as BiscuitSize) : undefined;
    const domino = typeof t.domino === 'string' && DOMINO_SIZES.includes(t.domino as DominoSize) ? (t.domino as DominoSize) : undefined;
    const dowel = typeof t.dowel === 'number' && Number.isFinite(t.dowel) && t.dowel > 0 ? t.dowel : undefined;
    const cam = t.cam === true;
    if ([biscuit, domino, dowel].filter((m) => m !== undefined).length + (cam ? 1 : 0) !== 1) continue;
    const f = hardwareFields(t);
    if (!f) continue;
    const entry: HardwareType = { id: '', name: f.name, packSize: f.packSize, pricePerPack: f.price, ...(biscuit !== undefined ? { biscuit } : {}), ...(domino !== undefined ? { domino } : {}), ...(dowel !== undefined ? { dowel } : {}), ...(cam ? { cam: true as const } : {}), ...(f.weight !== undefined ? { weight: f.weight } : {}) };
    if (rememberedFor(entry, out)) continue;
    entry.id = takeRefId(t.id, seen);
    out.push(entry);
  }
  return out;
}

/**
 * Hardware types (hardware spec §2.1, §2.3), validated before every holder. Dropped, never clamped: a non-string or empty
 * name; a pack size that is not an integer in [1, PACK_SIZE_MAX]; a price that is neither absent/null nor a finite number
 * >= 0. Ids per document (inv 33, first wins; a `/` is kept, `takeRefId`, since uses reference the id); names deduped (`dedupeNames`).
 * The markers and the weight (schema 53: POUNDS per piece, finite and > 0) are dropped FIELD by field, the type kept.
 */
function validateHardwareTypes(raw: unknown): HardwareType[] {
  const out: HardwareType[] = [];
  const marked = new Set<string>();
  const markedDominos = new Set<string>();
  const markedDowels: number[] = [];
  let camMarked = false;
  const seen = new Set<string>();
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'object' || item === null) continue;
    const t = item as Record<string, unknown>;
    const f = hardwareFields(t);
    if (!f) continue;
    // The biscuit marker is one of `BISCUIT_SIZES` (five since schema 44), once per size (the FIRST type keeps it; a later one is kept without it).
    const marker = typeof t.biscuit === 'string' && BISCUIT_SIZES.includes(t.biscuit as BiscuitSize) && !marked.has(t.biscuit) ? (t.biscuit as BiscuitSize) : undefined;
    if (marker !== undefined) marked.add(marker);
    // The Domino marker (schema 45): one of `DOMINO_SIZES`, once per size, the first type keeps it.
    const dominoMarker = typeof t.domino === 'string' && DOMINO_SIZES.includes(t.domino as DominoSize) && !markedDominos.has(t.domino) ? (t.domino as DominoSize) : undefined;
    if (dominoMarker !== undefined) markedDominos.add(dominoMarker);
    // The dowel marker (schema 52, fu 677): a finite diameter > 0 (inches), once per diameter to 1e-9, the first type keeps it.
    const dowelMarker = typeof t.dowel === 'number' && Number.isFinite(t.dowel) && t.dowel > 0
      && !markedDowels.some((x) => Math.abs(x - (t.dowel as number)) <= 1e-9) ? t.dowel : undefined;
    if (dowelMarker !== undefined) markedDowels.push(dowelMarker);
    // The cam marker (schema 54, fu 600): exactly `true`, once per DOCUMENT, the first type keeps it; anything else drops the FIELD.
    const camMarker = t.cam === true && !camMarked;
    if (camMarker) camMarked = true;
    // The bolt declaration (schema 66, fu 1093): not a marker, so no once-per-value rule; malformed drops the FIELD.
    const bolt = boltDeclaration(t.bolt);
    out.push({ id: takeRefId(t.id, seen), name: f.name, packSize: f.packSize, pricePerPack: f.price, ...(marker !== undefined ? { biscuit: marker } : {}), ...(dominoMarker !== undefined ? { domino: dominoMarker } : {}), ...(dowelMarker !== undefined ? { dowel: dowelMarker } : {}), ...(camMarker ? { cam: true as const } : {}), ...(bolt ? { bolt } : {}), ...(f.weight !== undefined ? { weight: f.weight } : {}) });
  }
  return dedupeNames(out);
}

/** A holder's hardware (hardware spec §2.2; links, schema 36): an entry whose count is not an integer in [1, HARDWARE_COUNT_MAX], or whose
 *  type names no hardware type, is dropped; one typed entry per type and one link per (type, row), the first wins
 *  (`canonicalHardware`), canonical order. */
function validateHardware(raw: unknown, typeIds: ReadonlySet<string>, rowIds?: ReadonlySet<string>): HardwareUse[] {
  if (!Array.isArray(raw)) return [];
  const out: HardwareUse[] = [];
  for (const item of raw) {
    const u = item as Record<string, unknown> | null;
    if (!u || typeof u.type !== 'string' || !typeIds.has(u.type)) continue;
    if (typeof u.count !== 'number' || !Number.isInteger(u.count) || u.count < 1 || u.count > HARDWARE_COUNT_MAX) continue;
    // Schema 36 (hardware-from-holes spec §3.3): `row` names one of the part's OWN hole rows. A malformed or dangling one
    // drops the ENTRY; with no `rowIds` (a definition's or the project's list) any `row` drops it. An absent row stays absent.
    if (u.row !== undefined) {
      if (!rowIds || typeof u.row !== 'string' || !u.row || !rowIds.has(u.row)) continue;
      // Schema 55 (fu 666): `per`, one item per N holes of the row: an integer in [2, HARDWARE_COUNT_MAX], only on a link. Anything
      // else present (0, 1, a fraction, a string, null, or any `per` on a typed entry) drops the ENTRY, never clamped (as `count`).
      if (u.per !== undefined && !(Number.isInteger(u.per) && (u.per as number) >= 2 && (u.per as number) <= HARDWARE_COUNT_MAX)) continue;
      out.push({ type: u.type, count: u.count, row: u.row, ...(u.per !== undefined ? { per: u.per as number } : {}) });
    } else if (u.per !== undefined) continue;
    else out.push({ type: u.type, count: u.count });
  }
  return canonicalHardware(out);
}

/** A part's bands (spec §2.2): a band whose side is not one of the four, or whose type names no band type, is dropped;
 *  one per side (the first wins), canonical order. */
function validateBands(raw: unknown, typeIds: ReadonlySet<string>): Band[] {
  if (!Array.isArray(raw)) return [];
  const out: Band[] = [];
  for (const item of raw) {
    const b = item as Record<string, unknown> | null;
    const s = b?.side as Record<string, unknown> | undefined;
    if (!b || !s || (s.across !== 'length' && s.across !== 'width') || !VALID_FROMS.includes(s.from as CutFrom)) continue;
    if (typeof b.type !== 'string' || !typeIds.has(b.type)) continue;
    out.push({ side: { across: s.across, from: s.from as CutFrom }, type: b.type });
  }
  return canonicalBands(out);
}

/**
 * The well-formed guides out of raw data, in order.
 *
 * Drops rather than refuses, the same rule validateCuts follows and for the
 * same reason: a saved document must always open. Unlike a cut there is
 * nothing to clamp toward — a guide with a NaN coordinate has no nearest
 * legal position — so dropping is the only available repair.
 *
 * Duplicate ids ARE repaired, via `takeId` — the first guide with a given id
 * keeps it and later ones are re-minted (follow-ups 97 and 131, closed
 * together because closing either alone was the inconsistent half-measure).
 */
export function validateGuides(raw: unknown): Guide[] {
  if (!Array.isArray(raw)) return [];
  const guides: Guide[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const g = item as Record<string, unknown>;
    // A MISSING id still drops the guide; only a DUPLICATE of a well-formed one
    // is repaired. The two are different failures: a guide with no id is
    // malformed data, which this function drops by its stated rule, while a
    // duplicate is a perfectly good guide wearing a taken label.
    if (typeof g.id !== 'string' || !g.id) continue;
    const at = g.at;
    if (!Array.isArray(at) || at.length !== 3) continue;
    if (!at.every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
    const xyz: [number, number, number] = [at[0] as number, at[1] as number, at[2] as number];
    if (g.to !== undefined) {
      // An oblique line (schema 32, spec §2.3). A malformed `to`, or `axis` beside it, drops the entry: it never
      // degrades to a point. A `to` that makes the line axis-parallel loads as the axis line, canonical.
      if (g.axis !== undefined) continue;
      const to = g.to;
      if (!Array.isArray(to) || to.length !== 3 || !to.every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
      const line = lineThrough(xyz, [to[0] as number, to[1] as number, to[2] as number]);
      if (!line) continue;
      guides.push({ id: takeId(g.id, seen), ...line });
      continue;
    }
    if ('axis' in g && g.axis !== undefined) {
      // A line: any other axis value is malformed, and a malformed guide is dropped. The along-axis coordinate is
      // canonically 0 (spec §2.2), so a stray value is normalised, never a reason to drop.
      if (g.axis !== 'x' && g.axis !== 'y' && g.axis !== 'z') continue;
      xyz[g.axis === 'x' ? 0 : g.axis === 'y' ? 1 : 2] = 0;
      guides.push({ id: takeId(g.id, seen), at: xyz, axis: g.axis });
      continue;
    }
    guides.push({ id: takeId(g.id, seen), at: xyz });
  }
  return guides;
}

const finite3 = (v: unknown): [number, number, number] | null => validPosition(v);

/**
 * Saved views (schema 29, spec §2). Drops an entry that is malformed (not an object, a blank or non-string name, a bad camera,
 * an ortho camera without a positive height, a non-finite explode, an invalid section); repairs the rest: explode clamped to
 * [0, 1], a perspective `height` dropped, `hidden` filtered to unique strings, names trimmed and made unique in order, ids by
 * `takeId`. `hidden` is a hint, never a reference (inv 33).
 */
export function validateViews(raw: unknown): SavedView[] {
  if (!Array.isArray(raw)) return [];
  const views: SavedView[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const v = item as Record<string, unknown>;
    if (typeof v.name !== 'string' || !v.name.trim()) continue;
    const c = v.camera as Record<string, unknown> | null | undefined;
    if (typeof c !== 'object' || c === null || typeof c.ortho !== 'boolean') continue;
    const position = finite3(c.position);
    const target = finite3(c.target);
    if (!position || !target) continue;
    if (c.ortho && !(typeof c.height === 'number' && Number.isFinite(c.height) && c.height > 0)) continue;
    if (typeof v.explode !== 'number' || !Number.isFinite(v.explode)) continue;
    let section: Section | null = null;
    if (v.section !== null && v.section !== undefined) {
      section = validSection(v.section);
      if (!section) continue;
    } else if (v.section === undefined) continue;
    const hidden = Array.isArray(v.hidden) ? [...new Set(v.hidden.filter((h): h is string => typeof h === 'string'))] : [];
    const camera: SavedViewCamera = c.ortho
      ? { ortho: true, position, target, height: c.height as number }
      : { ortho: false, position, target };
    views.push({
      id: takeId(v.id, seen),
      name: uniqueName(v.name, views),
      camera,
      section,
      explode: Math.min(1, Math.max(0, v.explode)),
      hidden,
      // Schema 50 (fu 540): the selection and X-ray, a pair, present only when `selection` is an array (never repaired, inv 33).
      ...(Array.isArray(v.selection)
        ? { selection: [...new Set(v.selection.filter((h): h is string => typeof h === 'string'))], xray: v.xray === true }
        : {}),
    });
  }
  return views;
}

const DIM_FRACS: readonly unknown[] = [0, 0.5, 1];
const DIM_KEYS: readonly Dimension[] = ['length', 'width', 'thickness'];

/** A record with exactly the three dimension keys, each passing `ok`; null when it is anything else. */
function dimRecord<T>(raw: unknown, ok: (v: unknown) => boolean): Record<Dimension, T> | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return DIM_KEYS.every((k) => ok(r[k])) ? { length: r.length as T, width: r.width as T, thickness: r.thickness as T } : null;
}

/** One anchor: exactly one of the three shapes, or null. An object carrying both `frac` and `local` is malformed. */
function validAnchor(raw: unknown): DimAnchor | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const a = raw as Record<string, unknown>;
  if ('part' in a) {
    if (typeof a.part !== 'string' || 'at' in a || ('frac' in a) === ('local' in a)) return null;
    if ('frac' in a) {
      const frac = dimRecord<DimFrac>(a.frac, (v) => DIM_FRACS.includes(v));
      return frac ? { part: a.part, frac } : null;
    }
    const local = dimRecord<number>(a.local, (v) => typeof v === 'number' && Number.isFinite(v));
    return local ? { part: a.part, local } : null;
  }
  if ('frac' in a || 'local' in a) return null;
  const at = finite3(a.at);
  return at ? { at } : null;
}

/**
 * Placed dimensions (schema 33, spec §2.3; angles schema 89). Drops a malformed entry (a non-string id, an unknown axis, an anchor that is
 * none of the three shapes, a `frac` other than 0, 0.5 or 1, a non-finite number); ids by `takeId` in their own scope. A
 * well-formed entry is KEPT even when its part is gone: `part` is a hint resolved at read time, never repaired (inv 33).
 */
export function validateDimensions(raw: unknown): PlacedDimension[] {
  if (!Array.isArray(raw)) return [];
  const out: PlacedDimension[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const e = item as Record<string, unknown>;
    if (typeof e.id !== 'string') continue;
    if (e.axis === 'angle') {
      const [apex, a, b] = [validAnchor(e.apex), validAnchor(e.a), validAnchor(e.b)];
      if (apex && a && b) out.push({ id: takeId(e.id, seen), axis: 'angle', apex, a, b });
      continue;
    }
    if (e.axis !== 'x' && e.axis !== 'y' && e.axis !== 'z' && e.axis !== 'aligned') continue;
    const a = validAnchor(e.a);
    const b = validAnchor(e.b);
    if (!a || !b) continue;
    // A `view` that is not one drops the KEY alone (schema 88): the dimension prints in its default view.
    const view = e.view === 'front' || e.view === 'side' || e.view === 'top' ? { view: e.view } as const : {};
    // `offset` and `row` likewise (schema 91, fu 616): the line sits on its points, or its row is packed.
    const off = finite3(e.offset);
    const row = typeof e.row === 'number' && Number.isInteger(e.row) && e.row >= 0 ? { row: e.row } : {};
    out.push({ id: takeId(e.id, seen), a, b, axis: e.axis, ...view, ...(off && off.some((c) => c !== 0) ? { offset: off } : {}), ...row });
  }
  return out;
}

/** A raw position, or null when it is not three finite numbers. */
function validPosition(pos: unknown): [number, number, number] | null {
  if (!Array.isArray(pos) || pos.length !== 3 || !pos.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  return [pos[0], pos[1], pos[2]];
}

const validRotation = (r: unknown): Rotation => (VALID_ROTATIONS.includes(r as number) ? (r as Rotation) : 0);

/**
 * A part's SHARED fields (LINK_FIELDS), defaulted, with cuts validated against
 * them. The one rule set for a plain part's fields and a Shape's (components
 * spec §2.2), so the two cannot drift. Null when a dimension is not a positive
 * number: the caller decides whether that refuses the file (a part) or drops
 * the thing (a shape). `bad` names the first bad dimension.
 */
/**
 * A part's lean (splayed legs spec §3.1, §3.2), or undefined. Dropped, never clamped: not an object, any posture but
 * 'upright', a non-finite or out-of-bound slope (`withinBound`), a `face` other than width | thickness, or a zero lean
 * (no lean is no key). Kept in its seam-free form (`seamFree`), so the stored face never puts the twist at exactly 90°.
 * `square` (schema 25) is kept only when exactly `true`; anything else is dropped from the lean, which stays.
 */
function validateLean(raw: unknown, posture: Posture): Lean | undefined {
  if (posture !== 'upright' || typeof raw !== 'object' || raw === null) return undefined;
  const l = raw as Record<string, unknown>;
  if (typeof l.x !== 'number' || typeof l.z !== 'number' || !withinBound(l.x, l.z)) return undefined;
  if (l.face !== 'width' && l.face !== 'thickness') return undefined;
  if (l.x === 0 && l.z === 0) return undefined;
  return seamFree({ x: l.x, z: l.z, face: l.face, ...(l.square === true ? { square: true as const } : {}) });
}

/** A stored edge glue-up (stored glue-up spec §1, schema 61): kept only as `{ strips }`, an integer 2..`GLUE_MAX_STRIPS`; anything
 *  else drops the KEY (never the part). Kept on any grain and material: where it cannot apply, every output ignores it (`glueUpStrips`). */
function validateGlueUp(raw: unknown): BoardGlueUp | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const n = (raw as Record<string, unknown>).strips;
  return typeof n === 'number' && Number.isInteger(n) && n >= 2 && n <= GLUE_MAX_STRIPS ? { strips: n } : undefined;
}

function validateSharedFields(b: Record<string, unknown>, known: ReadonlySet<string>, bandIds: ReadonlySet<string>, hardwareIds: ReadonlySet<string>): { fields: Pick<Board, SharedField> } | { bad: Dimension } {
  for (const key of ['length', 'width', 'thickness'] as const) {
    if (!isPositiveFinite(b[key])) return { bad: key };
  }
  const material =
    typeof b.material === 'string' && known.has(b.material)
      ? b.material
      : DEFAULT_MATERIAL;
  const grain = VALID_GRAINS.includes(b.grain as Grain)
    ? (b.grain as Grain)
    : 'length';
  // 'Through thickness' is meaningless for a sheet good — plywood's grain is
  // its face-veneer direction, which always lies in the sheet plane. The
  // panel never offers it for plywood/MDF, but an imported or hand-edited
  // file could still carry it. A normalisation in the same family as the
  // name and material fallbacks above, not a migration — it does not bump
  // CURRENT_VERSION.
  const normalizedGrain = isSheetGood(material) && grain === 'thickness' ? 'length' : grain;
  const fields = {
    length: b.length as number,
    width: b.width as number,
    thickness: b.thickness as number,
    posture: VALID_POSTURES.includes(b.posture as Posture)
      ? (b.posture as Posture)
      : 'flat',
    grain: normalizedGrain,
    material,
  };
  const lean = validateLean(b.lean, fields.posture);
  // Round and rectangular tenons share ONE id scope per board: both tag their drawing edges `featureTag(id, 'tenon', tid)`, so a
  // collision would merge two keys. The round ones take their ids first (the first keeps its id, inv 33).
  const tenonIds = new Set<string>();
  const tenons = validateTenons(b.tenons, tenonIds, known);
  const dovetails = validateDovetails(b.dovetails);
  const rectTenons = validateRectTenons(b.rectTenons, tenonIds, known);
  const mortises = validateMortises(b.mortises, known);
  // Miter and face biscuit slots share ONE id scope per board (inv 33; the deciders' self-exclusion by id never skips another
  // slot). The miter slots take their ids first.
  const slotIds = new Set<string>();
  const miterSlots = validateMiterSlots(b.miterSlots, known, slotIds);
  const biscuitSlots = validateBiscuitSlots(b.biscuitSlots, slotIds);
  const miterKeys = validateMiterKeys(b.miterKeys, known);
  const glueUp = validateGlueUp(b.glueUp);
  // validateCuts reads only the dimensions; its `seen` set is its own, so a
  // shape's cut ids are scoped to the shape (invariant 33's per-board rule).
  // Profile runs spec §3.2/P7/P8: curves and profiles share one id scope; every curve profileOf recognises moves into
  // `profiles` (keeping its id), after the stored profiles.
  const ids = new Set<string>();
  const allCurves = validateCurveCuts(b.curves, ids);
  const curves = allCurves.filter((c) => !profileOf(c));
  const storedProfiles = validateProfiles(b.profiles, ids, fields, new Set(curves.map((c) => c.id)));
  const moved = allCurves.flatMap((c) => { const p = profileOf(c); return p ? [{ id: c.id, ...p }] : []; });
  // Holes validate FIRST: a hardware link resolves against these rows' final ids (takeId keeps the FIRST of a duplicate).
  const holes = validateHoleRows(b.holes, known);
  return { fields: { ...fields, cuts: validateCuts(b.cuts, fields), angleCuts: validateAngleCuts(b.angleCuts, fields), holes, curves, profiles: [...storedProfiles, ...moved], bands: validateBands(b.bands, bandIds), cornerRule: CORNER_RULES.includes(b.cornerRule as CornerRule) ? (b.cornerRule as CornerRule) : 'long', hardware: validateHardware(b.hardware, hardwareIds, new Set(holes.map((r) => r.id))), ...(lean ? { lean } : {}), ...(tenons ? { tenons } : {}), ...(dovetails ? { dovetails } : {}), ...(rectTenons ? { rectTenons } : {}), ...(mortises ? { mortises } : {}), ...(miterSlots ? { miterSlots } : {}), ...(miterKeys ? { miterKeys } : {}), ...(biscuitSlots ? { biscuitSlots } : {}), ...(glueUp ? { glueUp } : {}) } };
}

/**
 * A stored part. An object with a string `shape` and NO `length` key is a
 * shaped part (components spec §2): only its own fields are read, validated
 * exactly as a plain part's are. Anything else is a plain part, which refuses
 * the file on a bad dimension or position.
 *
 * `legacy` is passed only for a file below v11: a plain part carrying a
 * non-blank string `link` is recorded under the object returned, which is
 * what `linksToShapes` keys on. The key itself never reaches a stored part.
 */
function validateBoard(raw: unknown, index: number, seen: Set<string>, known: ReadonlySet<string>, bandIds: ReadonlySet<string>, hardwareIds: ReadonlySet<string>, legacy?: Map<StoredBoard, string>): StoredBoard {
  const where = `board ${index + 1}`;
  if (typeof raw !== 'object' || raw === null) {
    throw new DocumentError(`${where} is not an object`);
  }
  const b = raw as Record<string, unknown>;
  const shaped = typeof b.shape === 'string' && b.shape !== '' && !('length' in b);

  const shared = shaped ? null : validateSharedFields(b, known, bandIds, hardwareIds);
  if (shared && 'bad' in shared) {
    throw new DocumentError(`${where} has an invalid ${shared.bad} — must be a positive number`);
  }

  const position = validPosition(b.position);
  if (!position) {
    throw new DocumentError(`${where} has an invalid position — expected three numbers`);
  }

  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const own = { id: takeId(b.id, seen), name: name || 'Board', position, rotation: validRotation(b.rotation), ...(isSwing(b.swing) ? { swing: b.swing } : {}) };
  // Schema 21 (mirrored links spec §3): a SHAPED part may be its Shape's mirror image, kept only when literally `true`.
  // A plain part's stray flag is never read (its features are already in its own hand).
  if (!shared) return { ...own, shape: b.shape as string, ...(b.mirrored === true ? { mirrored: true as const } : {}) };

  const board: Board = { ...own, ...shared.fields };
  if (legacy && typeof b.link === 'string' && b.link.trim() !== '') legacy.set(board, b.link);
  return board;
}

/**
 * Shapes (components spec §2.2, §2.3 step 1): not an object, no string id, a
 * duplicate id (the FIRST keeps it) or an invalid size is dropped, never
 * refusing the file. Fields are validated by the same rule set as a plain
 * part's. Nothing but a shaped part's `shape` references a shape id, so a
 * dropped duplicate leaves no reference to rewrite; a part naming a dropped
 * shape is dropped later (`dropUnresolved`, step 5).
 */
export function validateShapes(raw: unknown, known: ReadonlySet<string> = BUILT_IN_MATERIAL_IDS, bandIds: ReadonlySet<string> = new Set([BUILT_IN_BAND_ID]), hardwareIds: ReadonlySet<string> = new Set()): Shape[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const out: Shape[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const s = item as Record<string, unknown>;
    if (typeof s.id !== 'string' || !s.id || ids.has(s.id)) continue;
    // A shape with a bad size claims no id, so a later good one may keep it:
    // validateDefinitions' rule for a definition with no boards list.
    const shared = validateSharedFields(s, known, bandIds, hardwareIds);
    if ('bad' in shared) continue;
    ids.add(s.id);
    out.push({ id: s.id, ...shared.fields });
  }
  return out;
}

/** An assembly placement, or null for one that cannot be placed (spec §2.5).
 *  Shares the container's `seen` set with its parts (ids unique per container). */
function validateInstance(raw: unknown, seen: Set<string>): Instance | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const i = raw as Record<string, unknown>;
  if (typeof i.id !== 'string' || !i.id) return null;
  if (typeof i.definition !== 'string' || !i.definition) return null;
  const pos = i.position;
  if (!Array.isArray(pos) || pos.length !== 3 || !pos.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const name = typeof i.name === 'string' && i.name.trim() ? i.name.trim() : 'Assembly';
  return {
    id: takeId(i.id, seen), name, definition: i.definition,
    position: [pos[0], pos[1], pos[2]] as [number, number, number],
    rotation: VALID_ROTATIONS.includes(i.rotation as number) ? (i.rotation as Rotation) : 0,
    ...(i.mirrored === true ? { mirrored: true } : {}),
  };
}

const validateInstances = (raw: unknown, seen: Set<string>): Instance[] =>
  Array.isArray(raw) ? raw.flatMap((x) => validateInstance(x, seen) ?? []) : [];

/**
 * Definitions (spec §2.4 step 1): not an object, no string id, or no boards
 * list is dropped; a duplicate id keeps the FIRST. A board inside goes through
 * validateBoard, which refuses the file on a bad board exactly as it does at
 * the root.
 *
 * A definition whose id is `ROOT_STORAGE_ID` is dropped like a malformed one
 * (its instances then name a missing definition and are dropped by
 * repairTree): treeEdit routes that id to the root container, so keeping it
 * would send every edit inside it to the root's parts.
 */
function validateDefinitions(raw: unknown, known: ReadonlySet<string>, bandIds: ReadonlySet<string>, hardwareIds: ReadonlySet<string>, legacy?: Map<StoredBoard, string>): Definition[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const out: Definition[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const d = item as Record<string, unknown>;
    if (typeof d.id !== 'string' || !d.id || d.id === ROOT_STORAGE_ID || ids.has(d.id) || !Array.isArray(d.boards)) continue;
    ids.add(d.id);
    const seen = new Set<string>();
    const boards = d.boards.map((b, i) => validateBoard(b, i, seen, known, bandIds, hardwareIds, legacy));
    out.push({ id: d.id, boards, instances: validateInstances(d.instances, seen), hardware: validateHardware(d.hardware, hardwareIds) });
  }
  return out;
}

/**
 * v1 -> v2: the rotation select collapsed from four values to two, so 180 and
 * 270 fold onto 0 and 90.
 *
 * This runs on the RAW board data, before validateBoard. That ordering is
 * load-bearing: validateBoard falls back to 0 for any rotation outside
 * VALID_ROTATIONS, which was then [0, 90], so a stored 270 validated first would
 * come out as 0 rather than 90 — and unlike 0-vs-180, that is a different shape
 * on screen. Folding first leaves validateBoard's fallback as what it was meant
 * to be: last-resort handling for garbage.
 *
 * v1 had no cuts, so this fold is still right now that 180 and 270 exist again
 * (v8 restored them as true turns; migrating a v1 file never meets one).
 *
 * The fold is extent-neutral — boardExtents already treated 180 like 0 and 270
 * like 90 — so it must not adjust any position.
 *
 * The input is untrusted, so anything that is not an object passes straight
 * through for validateBoard to reject with its own message.
 */
function foldRotationToV2(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  const b = raw as Record<string, unknown>;
  if (b.rotation === 180) return { ...b, rotation: 0 };
  if (b.rotation === 270) return { ...b, rotation: 90 };
  return raw;
}

/**
 * v2 -> v3: `standing` became `posture`, which names the dimension that points
 * up, and grain became a field of its own.
 *
 * `flat` and `on-edge` are exactly what the boolean meant, so this is
 * extent-neutral and adjusts no positions. Every v2 board had its fibres running
 * along its length, because that was the only thing v2 could express.
 *
 * Like the v1 -> v2 fold, it runs on raw board data before validateBoard, and
 * for the same reason: validateBoard's posture fallback is 'flat', so a board
 * with `standing: true` that reached it first would come out lying down.
 */
function addPostureToV3(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  const { standing, ...rest } = raw as Record<string, unknown>;
  return {
    ...rest,
    posture: standing === true ? 'on-edge' : 'flat',
    grain: 'length',
  };
}

/**
 * v3 -> v4: boards gained a list of cuts.
 *
 * The mildest step in the chain — the default is empty and validateBoard's
 * fallback would be the same empty array — but it runs in the same place as
 * the other two on purpose. The chain's value is that every step has one
 * shape, so the next step that DOES have a divergent fallback inherits the
 * correct structure instead of relying on its author noticing. See invariant 11.
 */
function addCutsToV4(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  const b = raw as Record<string, unknown>;
  return Array.isArray(b.cuts) ? raw : { ...b, cuts: [] };
}

/**
 * v7 -> v8: rotation 90 became a TRUE quarter turn (quarter-turns spec §4).
 * Before v8 it carried h0 on Z forward; now h0 runs reversed. So a 90° part's
 * cuts are mirrored along h0 and its world geometry is exactly what it was.
 * Only 90° parts WITH cuts change; everything else passes through untouched.
 * RAW data, before validateBoard (invariant 11): a malformed field is left for
 * validateCuts to judge, never thrown on here.
 */
function trueTurnsToV8(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  const b = raw as Record<string, unknown>;
  if (b.rotation !== 90 || !Array.isArray(b.cuts) || b.cuts.length === 0) return raw;
  const posture = VALID_POSTURES.includes(b.posture as Posture) ? (b.posture as Posture) : 'flat';
  const [h0] = horizontalOf(posture);
  const size = b[h0];
  if (typeof size !== 'number' || !Number.isFinite(size)) return raw;
  return { ...b, cuts: b.cuts.map((c) => mirrorCutAlong(c, h0, size)) };
}

/**
 * v11 -> v12 (follow-up 215): on-edge's frame now reverses thickness (axisFrame), so every posture has
 * one hand. An on-edge part's stored cuts are mirrored along thickness so its world solids are unchanged.
 * Runs AFTER validation and linksToShapes (posture, thickness and cuts are validated, and a file below
 * v11 has its Shapes by now) and BEFORE repairTree. NOT idempotent: the `d.version < 12` guard is all
 * that stops a v12 file being mirrored again on every load (as v8's).
 */
export function onEdgeToV12(doc: SloydDocument): SloydDocument {
  const mirror = <T extends { posture: Posture; thickness: number; cuts: Cut[] }>(b: T): T =>
    b.posture === 'on-edge' && b.cuts.length > 0
      ? { ...b, cuts: b.cuts.map((c) => mirrorCutAlong(c, 'thickness', b.thickness) as Cut) }
      : b;
  const part = (b: StoredBoard): StoredBoard => (isShaped(b) ? b : mirror(b));
  return {
    ...doc,
    boards: doc.boards.map(part),
    definitions: doc.definitions.map((d) => ({ ...d, boards: d.boards.map(part) })),
    shapes: doc.shapes.map(mirror),
  };
}

/**
 * Validate and upgrade a parsed document to the current schema.
 * Throws DocumentError with a human-readable reason. Never partially loads:
 * either the whole document validates or nothing is returned.
 */
export function migrateDocument(raw: unknown): SloydDocument {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new DocumentError('This file is not a Sloyd project.');
  }
  const d = raw as Record<string, unknown>;

  if (typeof d.version !== 'number' || !Number.isFinite(d.version)) {
    throw new DocumentError('This file is missing a version and is not a Sloyd project.');
  }
  if (!Number.isInteger(d.version) || d.version < 1) {
    throw new DocumentError(
      `This file has an invalid version (${d.version}) and cannot be opened.`,
    );
  }
  if (d.version > CURRENT_VERSION) {
    throw new DocumentError(
      `This project was saved by a newer version of Sloyd (file version ${d.version}, ` +
      `this build understands up to ${CURRENT_VERSION}).`,
    );
  }

  if (!Array.isArray(d.boards)) {
    throw new DocumentError('This project has no boards list and cannot be opened.');
  }

  // The size limits (code review R7, D3; `caps.ts`), on the RAW file before anything grows it: a project past one hung the
  // app on every reload. Refused whole, in plain words; the project's key is never overwritten (inv 31).
  const capped = capFault(d);
  if (capped) throw new DocumentError(capLoadSentence(capped));

  // Upgrade steps run one version at a time, on raw data, before validation.
  let rawBoards = d.boards;
  if (d.version < 2) rawBoards = rawBoards.map(foldRotationToV2);
  if (d.version < 3) rawBoards = rawBoards.map(addPostureToV3);
  if (d.version < 4) rawBoards = rawBoards.map(addCutsToV4);
  if (d.version < 8) rawBoards = rawBoards.map(trueTurnsToV8);

  const units = d.units as { display?: unknown; precision?: unknown } | undefined;
  // No schema step (metric-display spec R6): an older build reads 'metric-mm' as imperial.
  const display: LengthDisplay = units?.display === 'metric-mm' ? 'metric-mm' : 'imperial-fractional';
  const precision =
    units && typeof units.precision === 'number' && Number.isFinite(units.precision) && units.precision > 0
      ? units.precision
      : 16;

  // A DOCUMENT-level field, so unlike foldRotationToV2/addPostureToV3/
  // addCutsToV4 it has no per-board upgrade step: it is read defensively off
  // the raw document and defaulted, exactly as `precision` above is. Defaulted
  // to DEFAULT_KERF, not clamped to the nearest boundary, when absent,
  // non-numeric, or outside [0, 1) — because a saved document must always
  // open, but a rejected value has no boundary that means anything (a
  // negative kerf and a bogus string are equally not-a-kerf). The `< 1`
  // upper bound exists because an inch-wide kerf is a typo, not a saw.
  const rawStock = d.stock;
  const kerf =
    typeof rawStock === 'object' && rawStock !== null && !Array.isArray(rawStock) &&
    typeof (rawStock as { kerf?: unknown }).kerf === 'number' &&
    Number.isFinite((rawStock as { kerf: number }).kerf) &&
    (rawStock as { kerf: number }).kerf >= 0 &&
    (rawStock as { kerf: number }).kerf < 1
      ? (rawStock as { kerf: number }).kerf
      : DEFAULT_KERF;
  // Schema 53 (fu 557): the glue-up allowances, read and defaulted exactly as `kerf` (absent, non-numeric or outside [0, limit) →
  // the default; the limits are typos, not glue-ups).
  const allowance = (key: 'glueWidth' | 'glueLength' | 'proud', limit: number, fallback: number): number => {
    const v = typeof rawStock === 'object' && rawStock !== null && !Array.isArray(rawStock) ? (rawStock as Record<string, unknown>)[key] : undefined;
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < limit ? v : fallback;
  };
  const glueWidth = allowance('glueWidth', GLUE_WIDTH_LIMIT, DEFAULT_GLUE_WIDTH);
  const glueLength = allowance('glueLength', GLUE_LENGTH_LIMIT, DEFAULT_GLUE_LENGTH);
  // Schema 77 (fu 487/499): the proud allowance, read and defaulted the same way.
  const proud = allowance('proud', PROUD_LIMIT, DEFAULT_PROUD);

  // Document-level, so — exactly like `stock` and unlike rotation, posture and
  // cuts — this has NO rawBoards.map step. There is no per-board version of a
  // guide, so invariant 11's hazard (validateBoard's fallback for a missing
  // field being a legal-but-wrong value rather than an absence) does not exist
  // here. Read defensively off the raw document; an absent field defaults
  // cleanly regardless of CURRENT_VERSION.
  const guides = validateGuides(d.guides);
  // Schema 15 (custom materials spec §2.3): document-level, no step. Validated BEFORE the parts, so a part,
  // a definition part or a shape naming a custom material this file carries keeps it; any other unknown
  // material falls back to pine, as before.
  const materials = validateCustomMaterials(d.materials);
  const known = new Set([...BUILT_IN_MATERIAL_IDS, ...materials.map((m) => m.id)]);
  const bandTypes = validateBandTypes(d.bandTypes, known);
  const bandIds = new Set(bandTypes.map((t) => t.id));
  // Hardware spec §2.3: types BEFORE every holder's entries — an entry naming no type is dropped against this set.
  const hardwareTypes = validateHardwareTypes(d.hardwareTypes);
  const hardwareIds = new Set(hardwareTypes.map((t) => t.id));
  const boardIds = new Set<string>();

  // ONE `seen` set threaded across the whole list, which is why this is not
  // a `dedupeIds` pass beside `dedupeNames`. A name needs a replacement
  // computed FROM its siblings, so it cannot be decided one board at a time;
  // an id needs nothing from them but "is this taken", which a set answers as
  // it goes. A second pass would leave two deciders for one field — the
  // validator minting an id that the pass may then overwrite.
  // v10 -> v11: a file below v11 may carry `link` labels. validateBoard
  // records each plain part's label under the object it returns; a v11 file's
  // stray `link` is ignored (no map is passed).
  const legacy = d.version < 11 ? new Map<StoredBoard, string>() : undefined;
  const boards = rawBoards.map((b, i) => validateBoard(b, i, boardIds, known, bandIds, hardwareIds, legacy));
  const instances = validateInstances(d.instances, boardIds);
  const definitions = validateDefinitions(d.definitions, known, bandIds, hardwareIds, legacy);
  let doc: SloydDocument = {
    version: CURRENT_VERSION,
    name: typeof d.name === 'string' && d.name ? d.name : 'Untitled',
    units: { display, precision },
    stock: { kerf, glueWidth, glueLength, proud },
    guides,
    views: validateViews(d.views),
    dimensions: validateDimensions(d.dimensions),
    boards,
    instances,
    definitions,
    shapes: validateShapes(d.shapes, known, bandIds, hardwareIds),
    materials,
    bandTypes,
    hardwareTypes,
    hardware: validateHardware(d.hardware, hardwareIds),
    // Schema 79 (fu 265): after the materials, against the same known set; `pruneMaterials` below drops an unused custom's price.
    prices: validatePrices(d.prices, known),
  };
  // Links first, while each stored part is still the object validateBoard
  // built (the `legacy` map is keyed by object). worldParts tolerates missing
  // definitions and cycles, so it is safe before repairTree; a v10 definition
  // placed twice is visited twice but converted once (same stored object).
  if (legacy) doc = linksToShapes(doc, legacy);
  // v11 -> v12 (fu 215): after linksToShapes (a file below v11 gets its Shapes first), before repairTree.
  if (d.version < 12) doc = onEdgeToV12(doc);
  // The load repair (components spec §2.3): the tree, sharing kept from v11
  // (step 4 copies only below it), names per container (invariant 8,
  // restated); then a part naming a missing shape is dropped (5), unused
  // shapes go (6) and a one-user shape dissolves (7).
  doc = repairTree(doc, { copyShared: d.version < 11 });
  return pruneMaterials(dissolveShapes(pruneShapes(dropStraySwings(dropUnresolved(doc)))));
}

/** A swing on an UPRIGHT part is dropped, the part kept (diagonal stretchers spec D6, schema 86). A shaped part's posture is its
 *  Shape's, so this runs once every part resolves. */
function dropStraySwings(doc: SloydDocument): SloydDocument {
  const shapes = shapeMap(doc);
  const fix = (bs: StoredBoard[]) => bs.map((b): StoredBoard => {
    if (b.swing === undefined || resolveBoard(shapes, b)?.posture !== 'upright') return b;
    const { swing: _swing, ...rest } = b;
    return rest as StoredBoard;
  });
  return { ...doc, boards: fix(doc.boards), definitions: doc.definitions.map((d) => ({ ...d, boards: fix(d.boards) })) };
}
